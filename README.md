# Train Nodes
 
A small browser playground for exploring how a train network decides whether a station can be reached. It's inspired by the freight trains in Satisfactory.
 
You describe a track layout in a simple text language, and the page reads it, lists the pieces, and logs what it finds. Eventually it will tell you whether each train can actually complete its timetable.
 
**Try it live:** [msfwebdude.github.io/track-definition-language-parser](https://msfwebdude.github.io/track-definition-language-parser/)
 
## Inspiration
 
In Satisfactory, freight trains run on a timetable, an ordered list of stations they loop through forever. Lay the track out wrong and you get the dreaded **"station unreachable"** message, even when the track is clearly connected.
 
The catch is direction. A train only drives forward, and a station has to be entered from the correct side. If the only way in leads to the back of the platform, the station might as well not be connected at all.
 
My usual fix in the game is a **balloon loop**. Past a remote station, I add a loop big enough for the train to turn around and head back down the same line it came in on, with no separate return track needed.
 
This project started with a simple question: how does the game work that out?
 
## The idea
 
A few concepts make the whole thing click:
 
- **Every piece of track is really two one-way lanes.** A train on it is heading toward one end or the other, so a train's position is "which piece, and which way am I going," not just "which piece."
- **Pieces connect at their ends, not as a whole.** It matters which end of a piece touches which end of the next one.
- **Switches only allow smooth moves.** A train can roll from the base to the left or right branch and back, but never straight from left to right, since that would be a U-turn.
- **Stations care about direction.** A train docks only when it enters through the station's input end. It can still pass through the other way, it just won't stop.
- **Unreachable belongs to a timetable leg, not a station.** A station nobody visits can sit unconnected forever. The real question is whether a train can get from each stop to the next one, including the leg from the last stop back to the first.
 
A balloon loop works because it's a path that leaves on one lane of the track and comes back on the other.
 
## Back history
 
This started as couch thinking, with no computer involved, just talking through how Satisfactory's trains might work under the hood.
 
The first idea was a grid where you drag track pieces around. I decided to strip that away and start with a text area instead. That leaves just the real problem, the graph and the search, and the graphics can come later as another way of showing the same data.
 
Graphviz's DOT language came up as a possible format, since its arrows are naturally one-way. That led to the key realization: arrows between whole pieces aren't enough, because every piece has two ends and it matters which end connects to what. So the ends became the things that connect.
 
The notation went through a few rounds from there:
 
- `input` and `output` on plain track were renamed to `endOne` and `endTwo`, since track has no direction of its own. Stations keep `input` and `output`, because they really do care which way a train arrives.
- `connection` was limited to exactly two ends. A switch is simply its own element with three ends: `base`, `left` and `right`.
- Timetable stops got numbers, which are only used for sorting, so stops can be written in any order.
 
A hand-drawn sketch of two stations sharing one line, with a balloon loop at each end, became the first test layout. It's included as the default text in the page.
 
## The track definition language
 
One statement per line, with arguments in parentheses.
 
| Statement | Purpose |
| --- | --- |
| `train("name")` | Declares a train |
| `track("name")` or `track("name", length)` | Declares a piece of track, with an optional length |
| `switch("name")` | Declares a switch |
| `station("name")` | Declares a station |
| `freight("name")` | Declares a freight platform |
| `connection(a.end, b.end)` | Joins two ends together |
| `placement(train, element, element.end)` | Puts a train on an element, facing one of its ends |
| `timetable(train, order, station)` | Adds a stop to a train's timetable |
 
Each element type comes with its own named ends:
 
| Type | Ends |
| --- | --- |
| track | `endOne`, `endTwo` |
| freight | `endOne`, `endTwo` |
| station | `input`, `output` |
| switch | `base`, `left`, `right` |
 
A few rules:
 
- Lines starting with `#` are comments. Comments take up the whole line. Comments can also be added to the end of a definition.
- Names use letters, digits and underscores, and start with a letter.
- Timetable numbers only set the order. Spacing them out, like 10, 20, 30, leaves room to slip a stop in later.
- Track length is optional and defaults to 1. It must be a positive number, and decimals like 12.5 are fine. Lengths are what Dijkstra's algorithm uses to find the shortest route.
- Stations, freight platforms and switches will get a default length per type. With every length left at 1, the shortest route is simply the one with the fewest pieces.
 
### Example
 
This is the example layout from the Load Example Track button, with a balloon loop at each end. The green arrows show which way each station docks.
 
![Example track layout with a balloon loop at each end](assets/images/example-track.svg)
 
```
# elements
train("oreTrain")
 
track("T1", 23)
track("T2", 40)
track("T3", 8)
track("T4", 24)
track("T5", 38)
track("T6", 8)
track("T7", 16)
track("T8", 32)
track("T9", 21)
switch("SW1")
switch("SW2")
station("S1")
station("S2")
freight("F1")
freight("F2")
 
# top loop
connection(T1.endTwo, T2.endTwo)
connection(SW1.left, T1.endOne)
connection(SW1.right, T2.endOne)
connection(SW1.base, T3.endOne)
 
# main line
connection(T3.endTwo, S1.output)
connection(S1.input, F1.endOne)
connection(F1.endTwo, T4.endOne)
connection(T4.endTwo, T5.endOne)
connection(T5.endTwo, T6.endOne)
connection(T6.endTwo, F2.endOne)
connection(F2.endTwo, S2.input)
connection(S2.output, T7.endOne)
 
# bottom loop
connection(T7.endTwo, SW2.base)
connection(SW2.left, T8.endOne)
connection(SW2.right, T9.endOne)
connection(T8.endTwo, T9.endTwo)
 
# oreTrain placement
placement(oreTrain, T5, T5.endOne)
 
# oreTrain timetable
timetable(oreTrain, 10, S1)
timetable(oreTrain, 20, S2)
```
 
## How it works
 
Reading a definition happens in two phases:
 
1. **Reading the text.** Each line is trimmed, blanks and comments are skipped, and the line is split into its kind and its arguments. This phase knows nothing about trains.
2. **Building the network.** Elements are collected by name, then connections, placements and timetables are attached to them. This is where missing names, unknown ends and duplicates get reported.
 
From there, a search starts from the train's position and spreads through every legal move. If it never arrives at the next stop through that station's input end, that leg is unreachable. Finding the *shortest* route, using Dijkstra's algorithm, comes after that.
 
## Status
 
- [x] Page layout with definition, elements and log panels
- [x] Reading lines and listing elements by type
- [x] Connections
- [x] Placements
- [x] Error reporting with line numbers
- [x] Timetables (parsing done, sorting next)
- [x] Lengths for every piece (optional track length added)
- [x] Load, Parse and Simulate buttons 
- [x] Reachability check for each timetable leg
- [x] Shortest routes with Dijkstra's algorithm

Completed on 12/12/2026, 9:37:35 PM
 
## Running it
 
It's plain HTML, CSS and JavaScript, with no build step and no dependencies. The live version is hosted on [GitHub Pages](https://msfwebdude.github.io/track-definition-language-parser/) and republishes on every push to `main`. To run it locally, open `index.html` in a browser, or serve the folder with something like VSCode's Live Server.
 
## Project layout
 
```
track-definition-language-parser/
  index.html
  README.md
  LICENSE
  assets/
    css/style.css
    images/example-track.svg
    js/main.js
```
 
## AI disclosure
 
I wrote the core JavaScript: the parser, the pathfinding and the simulation. Claude wrote the HTML, CSS, this README and the example diagram, helped with the regex patterns, and acted as a sounding board and code reviewer while I learned Dijkstra's algorithm. Thanks Claude.