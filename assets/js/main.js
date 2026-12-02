class TrackNodes {
  constructor(params) {
    this.params           = params;
    this.commentPrefix    = '#';
    this.layoutElements   = {};
    this.logOutputElement = document.getElementById('logOutput');
    this.elementListUL    = document.getElementById('elementList');
  }

  parseTrackDefinition = (textArea) => {

    let lines  = `${textArea.value}`.split('\n');
    let errors = [];

    let doesArgumentHaveProperQuotes = (argument) => {
      if (!(argument.startsWith('"') && argument.endsWith('"'))) return false
      return true;
    };
    let recordError = (message) => {
      errors.push(message);
      this.writeLogLine(message, true);
    };

    this.clearLog();

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim();
      
      // skip comment and blank lines
      if (!(line == '' || line.startsWith(this.commentPrefix))) {
        let parensOpen  = line.indexOf('(');
        let parensClose = line.indexOf(')');

        // had parens
        if (parensOpen > 0 && parensClose > parensOpen) {
          let operator = line.substring(0, parensOpen).trim().toLowerCase();
          let operands = line.substring(parensOpen + 1, parensClose);
          let argArray = operands.split(',').map(e => e.trim());

          this.writeLogLine(`found ${operator} with parameters ${operands}`);
          
          switch (operator) {
            case 'freight':
            case 'station':
            case 'switch':
            case 'track':
            case 'train':
              if (doesArgumentHaveProperQuotes(argArray[0])) {
                this.layoutElements[argArray[0].replace(/"/gi, '')] = { type: operator };
              }
              else {
                recordError('Syntax error, malformed argument, bad quotes');
              }
              break;


            case 'connection':
              
              break;

            case 'placement':
              
              break;

            case 'timetable':
              
              break;
          
            default:
              break;
          }

        }
        else {
          recordError('Syntax error, malformed statement, missing parenthesis');
        }
      }
    }

    this.makeElementTree();

  }

  makeElementTree = () => {
    this.elementListUL.innerHTML = '';

    let filterObjectByType = (type) => {
      return Object.fromEntries(Object.entries(this.layoutElements).filter(([elementName, elementDetails]) => elementDetails.type == type));
    };
    let getElementForName = (title) => {
      let li = document.createElement('li');
      li.textContent = title;
      li.className   = 'li-element-child';
      return li;
    }
    let makeHeaderForName = (title) => {
      let li = document.createElement('li');
      li.className   = 'li-element-header';
      li.textContent = title;
      this.elementListUL.append(li);
    };

    let trains      = filterObjectByType('train');
    let tracks      = filterObjectByType('track');
    let switches    = filterObjectByType('switch');
    let stations    = filterObjectByType('station');
    let freights    = filterObjectByType('freight');
    let connections = filterObjectByType('connection');
    let placements  = filterObjectByType('placement');
    let timetables  = filterObjectByType('timetable');


    // trains
    makeHeaderForName('Trains');
    for (let train in trains) {
      this.elementListUL.append(getElementForName(train))
    }

    // tracks
    makeHeaderForName('Tracks');
    for (let track in tracks) {
      this.elementListUL.append(getElementForName(track))
    }

    // switches
    makeHeaderForName('Switches');
    for (let sw in switches) {
      this.elementListUL.append(getElementForName(sw))
    }

    // stations
    makeHeaderForName('Stations');
    for (let station in stations) {
      this.elementListUL.append(getElementForName(station))
    }

    // freights
    makeHeaderForName('Freight');
    for (let freight in freights) {
      this.elementListUL.append(getElementForName(freight))
    }

    // connections
    makeHeaderForName('Connections');
    for (let connection in connections) {
      this.elementListUL.append(getElementForName(connection))
    }

    // placements
    makeHeaderForName('Placements');
    for (let placement in placements) {
      this.elementListUL.append(getElementForName(placement))
    }

    // timetables
    makeHeaderForName('Timetables');
    for (let timetable in timetables) {
      this.elementListUL.append(getElementForName(timetable))
    }

  }

  writeLogLine = (messageText, isError = false) => {
    const timestampText    = new Date().toLocaleTimeString();
    const logLineText      = `[${timestampText}] ${isError ? 'ERROR: ' : ''}${messageText}\n`;
    
    this.logOutputElement.append(logLineText);
    this.logOutputElement.scrollTop = this.logOutputElement.scrollHeight;
  }

  clearLog = () => {
    this.logOutputElement.textContent = '';
  }
}

const trackNodes = new TrackNodes();

