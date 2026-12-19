class TrackNodes {
  constructor() {
    this.errors                = [];
    this.trackStatuses         = [];
    this.commentPrefix         = '#';
    this.layoutElements        = {};
    this.elementListPanel      = {};
    this.logOutputElement      = document.getElementById('logOutput');
    this.elementListUL         = document.getElementById('elementList');
    this.wholeNumberPattern    = /^[0-9]+$/;
    this.positiveNumberPattern = /^[0-9]+(\.[0-9]+)?$/;
    this.identifierPattern     = /^[A-Za-z][A-Za-z0-9_]*$/;
    this.endIdentifierPattern  = /^[A-Za-z][A-Za-z0-9_]*\.[A-Za-z][A-Za-z0-9_]*$/;
    this.layoutRules           = {
      TERMINATORS: {
        "track":   ['endOne', 'endTwo'],
        "freight": ['endOne', 'endTwo'],
        "station": ['input',  'output'],
        "switch":  ['base',   'left', 'right'],
        "train":   []
      },
      DEFAULT_LENGTHS: {
        "track":   1,
        "freight": 16,
        "station": 16,
        "switch":  3,
        "train":   0
      },
      STATION_PASS_PENALTIES: {
        "forward":   100,
        "backwards": 110
      }
    };
  }

  filterObjectByType = (object, type) => {
    const allEntries      = Object.entries(object);
    const matchingEntries = allEntries.filter(
      ([elementName, elementDetails]) => elementDetails.type === type
    );

    return Object.fromEntries(matchingEntries);
  };

  filterLayoutElementsByType = (type) => {
    return this.filterObjectByType(this.layoutElements, type);
  };

  filterElementListByType = (type) => {
    return this.filterObjectByType(this.elementListPanel, type);
  };

  getReverseEndings = (ending) => {
    switch (ending) {
      case 'endOne':
        return ['endTwo']
        break;

      case 'endTwo':
        return ['endOne']
        break;

      case 'input':
        return ['output']
        break;

      case 'output':
        return ['input']
        break;

      case 'base':
        return ['left', 'right']
        break;

      case 'left':
        return ['base']
        break;

      case 'right':
        return ['base']
        break;
    
      default:
        return [];
        break;
    }
  };

  getNeighbors = (startState) => {
    let neighbors = [];
    let exitingEnds = this.getReverseEndings(startState.entering);
    for (let exitIndex = 0; exitIndex < exitingEnds.length; exitIndex++) {
      let exitingEnd = exitingEnds[exitIndex];
      let connection = this.layoutElements[startState.location].connections[exitingEnd];
      // { connectedToElement: 'element;', connectedToEnding: 'endOne', lineNumber: 10 }
      if (connection.connectedToElement && connection.connectedToEnding) {
        neighbors.push(
          { 
            location: connection.connectedToElement, 
            entering: connection.connectedToEnding
          }
        );
      }
    }
    return neighbors;
  };

  getStateKey = (state) => {
    return `${state.location}.${state.entering}`;
  };

  findRoute = (startState, destinationState) => {
    // state parameters { location: trackElement, entering: 'endTwo' }
    // returns [err, { reachable: true, cost: 220, route: [{ location: 'T5', entering: 'endTwo' }, ...]}]

    let findShortest = (unvisitedArray, routeTableObject) => {
      let originalIndex = null;
      let distance      = Infinity;

      for (let unvisitedIndex = 0; unvisitedIndex < unvisitedArray.length; unvisitedIndex++) {
        let unvisited = unvisitedArray[unvisitedIndex];
        let stateKey  = this.getStateKey(unvisited);

        if (!(stateKey in routeTableObject)) {
          return [{ message: `state key ${stateKey} was not found in route table` }, null];
        }

        let routeTableDistance = routeTableObject[stateKey].distance;
        if (routeTableDistance < distance) {
          distance      = routeTableDistance;
          originalIndex = unvisitedIndex;
        }
      }

      if (originalIndex == null) {
        return [{ message: `something went wrong, no unvisited` }, null];
      }

      let returnObject = {
        index:    originalIndex,
        state:    unvisitedArray[originalIndex],
        distance: distance
      };

      return [null, returnObject];
    };

    let unvisited  = [startState];
    let routeTable = {};
    let visited    = new Set();

    routeTable[this.getStateKey(startState)] = {
      distance: 0,
      parent:   null,
      node:     startState
    };

    while (unvisited.length > 0) {
      let [err, stateInfo] = findShortest(unvisited, routeTable);
      // stateInfo { index: 0, state: { location: 'T4', entering: 'endTwo' }, distance: 25 }
      if (err) {
        return [err, null];
      }
      else {
        unvisited.splice(stateInfo.index, 1);
        let thisState = stateInfo.state;
        if(this.getStateKey(thisState) == this.getStateKey(destinationState)) {
          // found destination
          let walkedRoute = [];
          let thisNode    = routeTable[this.getStateKey(thisState)];
          let parentNode  = thisNode.parent;
          while (parentNode) {
            walkedRoute.unshift(thisNode.node);
            parentNode  = thisNode.parent;
            thisNode    = routeTable[parentNode];
          }

          let findRouteReturn = { 
            reachable: true, 
            cost:      stateInfo.distance, 
            route:     walkedRoute
          };
          this.writeLogLine(`found route to destination ${this.getStateKey(destinationState)}`);
          return [null, findRouteReturn];
        }

        visited.add(this.getStateKey(thisState));

        let neighbors = this.getNeighbors(thisState);

        for (let neighborIndex = 0; neighborIndex < neighbors.length; neighborIndex++) {
          let neighbor        = neighbors[neighborIndex];
          let neighborKey     = this.getStateKey(neighbor);
          let neighborElement = this.layoutElements[neighbor.location];

          if (visited.has(neighborKey)) continue;

          let penaltyLength = 0;
          if (neighborElement.type == 'station' && neighborKey != this.getStateKey(destinationState)) {
            if (neighbor.entering == 'input')  penaltyLength = this.layoutRules.STATION_PASS_PENALTIES.forward;
            if (neighbor.entering == 'output') penaltyLength = this.layoutRules.STATION_PASS_PENALTIES.backwards;
          }

          this.writeLogLine(`Element ${this.getStateKey(thisState)} neighbor ${neighborKey} has a length of ${neighborElement.length} ${(penaltyLength == 0 ? '' : 'with a penalty length of ' + penaltyLength)}`);

          let totalDistance = stateInfo.distance + neighborElement.length + penaltyLength;

          if (!(neighborKey in routeTable)) {
            unvisited.push(neighbor);

            routeTable[neighborKey] = {
              distance: totalDistance,
              parent:   this.getStateKey(thisState),
              node:     neighbor
            };            
          }
          else {
            if (routeTable[neighborKey].distance > totalDistance) {
              routeTable[neighborKey].distance = totalDistance;
              routeTable[neighborKey].parent   = this.getStateKey(thisState);
            }
          }
        }   
      }
    }

    // exiting while loop means destination unreachable
    this.writeLogLine(`destination unreachable ${this.getStateKey(destinationState)}`);
    let destinationUnreachableReturn = { 
      reachable: false, 
      cost:      Infinity, 
      route:     []
    };
    return [null, destinationUnreachableReturn];
  };

  parseTrackDefinition = () => {

    let lines           = self.trackDefinitionInput.value.split('\n');
    let connectionIndex = 0;

    this.errors         = [];
    this.trackStatuses  = [];

    let isArgumentFormattedWell = (argument) => {
      let nakedArgument = `${argument}`;
      if (argument.startsWith(`"`) && argument.endsWith(`"`)) {
        nakedArgument = nakedArgument.substring(1, nakedArgument.length - 1);
      }

      if (!argument.startsWith(`"`))                   return false;
      if (!argument.endsWith(`"`))                     return false;
      if (argument == '""')                            return false;
      if (!this.identifierPattern.test(nakedArgument)) return false;

      return true;
    };
    let recordError = (message) => {
      this.errors.push(message);
      this.writeLogLine(message, true);
    };

    this.clearLog();
    this.layoutElements   = {};
    this.elementListPanel = {};

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      let line       = lines[lineIndex].trim();
      let lineNumber = lineIndex + 1;
      
      // skip comment and blank lines
      if (!(line == '' || line.startsWith(this.commentPrefix))) {

        let parensOpen     = line.indexOf('(');
        let parensClose    = line.indexOf(')');
        let hasLineComment = line.indexOf('#') > -1;

        if (hasLineComment) {
          line = line.split('#')[0].trim();
        }

        // had parens
        if (parensOpen > 0 && parensClose > parensOpen && line.endsWith(')') ) {
          let operator = line.substring(0, parensOpen).trim().toLowerCase();
          let operands = line.substring(parensOpen + 1, parensClose);
          let argArray = operands.split(',').map(element => element.trim());

          this.writeLogLine(`found ${operator} with parameters ${operands}`);
          
          switch (operator) {
            case 'freight':
            case 'station':
            case 'switch':
            case 'train':
              let singularArgument = argArray[0];
              let cleanedArgument  = singularArgument.replace(/"/gi, '');

              if (argArray.length != 1) {
                recordError(`Syntax error, line number ${lineNumber}, ${operator} takes one argument, a name like ${operator}("A1")`);
              }
              else {
                if (cleanedArgument in this.layoutElements) {
                  let priorElement = this.layoutElements[cleanedArgument];
                  recordError(`Duplicate name, line number ${lineNumber}, ${cleanedArgument} was already declared as a ${priorElement.type} on line ${priorElement.lineNumber}`);
                }
                else {
                  if (isArgumentFormattedWell(singularArgument)) {
                    let terminators = [...this.layoutRules.TERMINATORS[operator]];

                    // add element to panel
                    this.elementListPanel[cleanedArgument] = { 
                      name:        cleanedArgument,
                      type:        operator,
                    };
                    
                    // add object
                    this.layoutElements[cleanedArgument] = { 
                      name:        cleanedArgument,
                      type:        operator,
                      lineNumber:  lineNumber,
                      terminators: terminators,
                      connections: {},
                      length:      this.layoutRules.DEFAULT_LENGTHS[operator],
                    };

                    // special case for train
                    if (operator == 'train') {
                      let train = this.layoutElements[cleanedArgument];
                      train.placement  = null;
                      train.timetable  = [];
                      train.simulation = {};
                    }

                    // add terminator connections to object
                    for (let terminatorIndex = 0; terminatorIndex < terminators.length; terminatorIndex++) {
                      let terminator = terminators[terminatorIndex];
                      this.layoutElements[cleanedArgument].connections[terminator] = {
                        connectedToElement: null,
                        connectedToEnding:  null,
                        lineNumber:         lineNumber,
                      };
                    }
                  }
                  else {
                    recordError(`Syntax error, line number ${lineNumber}, malformed argument, bad quotes or name`);
                  }
                }
              }
              break;

            case 'track':
              if (argArray.length < 1 || argArray.length > 2 ) {
                recordError(`Syntax error, line number ${lineNumber}, track takes one or two arguments, track("name", length) or track("name") which defaults to length of ${this.layoutRules.DEFAULT_LENGTHS.track}`);
              }
              else {
                let trackName        = argArray[0];
                let trackLength      = this.layoutRules.DEFAULT_LENGTHS.track;
                let cleanedTrackName = trackName.replace(/"/gi, '');
                let elementsFine     = true;

                // check for well formatted argument
                if (!isArgumentFormattedWell(trackName)) {
                  recordError(`Syntax error, line number ${lineNumber}, malformed argument, bad quotes or name`);
                  elementsFine = false;
                }

                if (elementsFine) {
                  if (argArray.length == 2) {
                    // check for positive number length
                    if (!(this.positiveNumberPattern.test(argArray[1]))) {
                      recordError(`Syntax error, line number ${lineNumber}, ${argArray[1]} is not a valid length for track ${cleanedTrackName}, expected a positive number like 17 or 12.5`);
                      elementsFine = false;
                    }
                    else {
                      // check for non zero length
                      if (Number(argArray[1]) <= 0) {
                        recordError(`Zero length error, line number ${lineNumber}, ${argArray[1]} is not a valid length for track ${cleanedTrackName}, cannot be zero length, expected a positive number like 17 or 12.5`);
                        elementsFine = false;                    
                      }
                      else {
                        trackLength = Number(argArray[1]);
                      }
                    }
                  }

                  // check for duplicate name
                  if (cleanedTrackName in this.layoutElements) {
                    let priorElement = this.layoutElements[cleanedTrackName];
                    recordError(`Duplicate name, line number ${lineNumber}, ${cleanedTrackName} was already declared as a ${priorElement.type} on line ${priorElement.lineNumber}`);
                    elementsFine = false;
                  }
                  

                  if (elementsFine) {
                    let terminators = [...this.layoutRules.TERMINATORS[operator]];

                    // add element to panel
                    this.elementListPanel[cleanedTrackName] = { 
                      name: `${cleanedTrackName} with a length of ${trackLength}m`,
                      type: operator,
                    };
                    
                    // add object
                    this.layoutElements[cleanedTrackName] = { 
                      name:        cleanedTrackName,
                      type:        operator,
                      lineNumber:  lineNumber,
                      terminators: terminators,
                      connections: {},
                      length:      trackLength
                    };

                    // add terminator connections to object
                    for (let terminatorIndex = 0; terminatorIndex < terminators.length; terminatorIndex++) {
                      let terminator = terminators[terminatorIndex];
                      this.layoutElements[cleanedTrackName].connections[terminator] = {
                        connectedToElement: null,
                        connectedToEnding:  null,
                        lineNumber:         lineNumber,
                      };
                    }
                  }
                }
              }
              break;

            case 'connection':
              // connection must have two elements
              if (argArray.length == 2) {
                let endOne        = { text: argArray[0] };
                let endTwo        = { text: argArray[1] };
                let endRegexValid = true;

                // check end one for valid identifier pattern
                if (!this.endIdentifierPattern.test(endOne.text)) {
                  recordError(`Syntax error, line number ${lineNumber}, ${endOne.text} is not a valid end, expected element.end like T5.endOne`);
                  endRegexValid = false;
                }
                // check end two for valid identifier pattern
                if (!this.endIdentifierPattern.test(endTwo.text)) {
                  recordError(`Syntax error, line number ${lineNumber}, ${endTwo.text} is not a valid end, expected element.end like T5.endOne`);
                  endRegexValid = false;
                }

                if (endRegexValid) {
                  let elementsFine  = true;

                  [ endOne.element, endOne.ending ] = endOne.text.split('.');
                  [ endTwo.element, endTwo.ending ] = endTwo.text.split('.');

                  // connection elements for end one must exist in layout elements
                  if (!(endOne.element in this.layoutElements)) {
                    recordError(`Unknown name, line number ${lineNumber}, could not make connection, could not find element ${endOne.text}`);  
                    elementsFine = false;
                  }
                  // connection elements for end two must exist in layout elements
                  if (!(endTwo.element in this.layoutElements)) {
                    recordError(`Unknown name, line number ${lineNumber}, could not make connection, could not find element ${endTwo.text}`);  
                    elementsFine = false;
                  }

                  // check ending one is a valid terminator
                  if (this.layoutElements[endOne.element]) {
                    if (this.layoutElements[endOne.element].terminators.indexOf(endOne.ending) == -1){
                      recordError(`Unknown connection ending, line number ${lineNumber}, ${endOne.element} does not have an end of ${endOne.ending}`);  
                      elementsFine = false;
                    }
                  }
                  // check ending two is a valid terminator
                  if (this.layoutElements[endTwo.element]) {
                    if (this.layoutElements[endTwo.element].terminators.indexOf(endTwo.ending) == -1){
                      recordError(`Unknown connection ending, line number ${lineNumber}, ${endTwo.element} does not have an end of ${endTwo.ending}`);  
                      elementsFine = false;
                    }
                  }

                  // check ending one element is not the same as ending two element
                  if (endOne.text == endTwo.text) {
                    recordError(`Connection invalid, line number ${lineNumber}, cannot connect to oneself`);  
                    elementsFine = false;
                  }

                  if (elementsFine) {
                    // check ending one terminator is not already connected 
                    let endOneElementConnection = this.layoutElements[endOne.element].connections[endOne.ending];
                    if (endOneElementConnection.connectedToElement != null) {
                      recordError(`End already connected, line number ${lineNumber}, ${endOne.text} is already connected to ${endOneElementConnection.connectedToElement}.${endOneElementConnection.connectedToEnding} on line ${endOneElementConnection.lineNumber}`);
                      elementsFine = false;
                    }
                    // check ending two terminator is not already connected 
                    let endTwoElementConnection = this.layoutElements[endTwo.element].connections[endTwo.ending];
                    if (endTwoElementConnection.connectedToElement != null) {
                      recordError(`End already connected, line number ${lineNumber}, ${endTwo.text} is already connected to ${endTwoElementConnection.connectedToElement}.${endTwoElementConnection.connectedToEnding} on line ${endTwoElementConnection.lineNumber}`);
                      elementsFine = false;
                    }    

                    if (elementsFine) {
                      this.elementListPanel[`connection${connectionIndex}`] = { 
                        name: `Connection from ${endOne.ending} on ${endOne.element} to ${endTwo.ending} on ${endTwo.element}`,
                        type: operator,
                      };

                      // connect element ending one to element ending two
                      endOneElementConnection.connectedToElement = endTwo.element;
                      endOneElementConnection.connectedToEnding  = endTwo.ending;
                      endOneElementConnection.lineNumber         = lineNumber;
                      // connect element ending two to element ending one
                      endTwoElementConnection.connectedToElement = endOne.element;
                      endTwoElementConnection.connectedToEnding  = endOne.ending;
                      endTwoElementConnection.lineNumber         = lineNumber;

                      connectionIndex++;
                    }
                  }
                }
              }
              else {
                recordError(`Syntax error, line number ${lineNumber}, malformed arguments, two arguments required for connection`);
              }

              break;

            case 'placement':
              if (argArray.length == 3) {
                let train        = { text: argArray[0] };
                let track        = { text: argArray[1] };
                let pointingEnd  = { text: argArray[2] };
                let elementsFine = true;

                [ pointingEnd.element, pointingEnd.ending ] = pointingEnd.text.split('.');
                
                // train must exist in layout elements
                if (!(train.text in this.layoutElements)) {
                  recordError(`Unknown train, line number ${lineNumber}, could not find train ${train.text}`);  
                  elementsFine = false;
                }
                // track must exist in layout elements
                if (!(track.text in this.layoutElements)) {
                  recordError(`Unknown track, line number ${lineNumber}, could not find track ${track.text}`);  
                  elementsFine = false;
                }
                if (this.layoutElements[train.text]) {
                  // train must of type train
                  if (this.layoutElements[train.text].type != 'train') {
                    recordError(`Unknown train, line number ${lineNumber}, ${train.text} is not a defined train`);  
                    elementsFine = false;
                  }
                  // check that train had not already been placed (train.placement == null)
                  if (this.layoutElements[train.text].placement != null) {
                    recordError(`Train already placed, line number ${lineNumber}, ${train.text} was already placed on ${this.layoutElements[train.text].placement.trackElement} facing ${this.layoutElements[train.text].placement.trackElement}.${this.layoutElements[train.text].placement.facingEnding} on line ${this.layoutElements[train.text].placement.lineNumber}`);
                    elementsFine = false;
                  }
                }
                if (this.layoutElements[track.text]) {
                  // track must be of type track
                  if (this.layoutElements[track.text].type != 'track') {
                    recordError(`Unknown track, line number ${lineNumber}, ${track.text} is not a defined track`);  
                    elementsFine = false;
                  }
                  // track terminator must exist
                  if (this.layoutElements[track.text].terminators.indexOf(pointingEnd.ending) == -1){
                    recordError(`Unknown track ending, line number ${lineNumber}, ${track.text} does not have an end of ${pointingEnd.ending}`);  
                    elementsFine = false;
                  }
                  // track pointing end must exist
                  if (track.text != pointingEnd.element) {
                    recordError(`Mismatch track and pointing direction, line number ${lineNumber}, ${pointingEnd.text} is not an end of ${track.text}`);  
                    elementsFine = false;
                  }
                }

                if (elementsFine) {
                  this.elementListPanel[line.replace(/[^a-zA-Z0-9]/g, '')] = { 
                    name: `Train on track ${track.text} facing ${pointingEnd.text}`,
                    type: operator,
                  };  

                  this.layoutElements[train.text].placement = {
                    trackElement: track.text,
                    facingEnding: pointingEnd.ending,
                    lineNumber:   lineNumber,                    
                  };
                }
              }
              else {
                recordError(`Syntax error, line number ${lineNumber}, malformed arguments, three arguments required for placement`);
              }
              break;

            case 'timetable':
              // check there are exactly three arguments
              if (argArray.length == 3) {

                let train        = { text: argArray[0] };
                let sortOrder    = { text: argArray[1], number: Number(argArray[1]) };
                let station      = { text: argArray[2] };
                let elementsFine = true;

                
                // check that train exists
                if (!(train.text in this.layoutElements)) {
                  recordError(`Unknown train, line number ${lineNumber}, could not find train ${train.text}`);  
                  elementsFine = false;
                }
                if (this.layoutElements[train.text]) {
                  // train must of type train
                  if (this.layoutElements[train.text].type != 'train') {
                    recordError(`Unknown train, line number ${lineNumber}, ${train.text} is not a defined train`);  
                    elementsFine = false;
                  }
                  
                  // check that sort order is not already used by this train
                  let existingSortTimeTableElement = this.layoutElements[train.text].timetable.findIndex(e => e.sortOrder == sortOrder.number);
                  if (existingSortTimeTableElement != -1){
                    let existingTimetableElement = this.layoutElements[train.text].timetable[existingSortTimeTableElement];
                    recordError(`Duplicate sort order, line number ${lineNumber}, ${train.text} already has stop ${sortOrder.text} at ${existingTimetableElement.stationElement} on line ${existingTimetableElement.lineNumber }`);  
                    elementsFine = false;
                  }
                }

                // check that sort order is a whole number
                if (!(this.wholeNumberPattern.test(sortOrder.text))) {
                  recordError(`Syntax error, line number ${lineNumber}, ${sortOrder.text} is not a whole number`);  
                  elementsFine = false;
                }


                // check that station exists
                if (!(station.text in this.layoutElements)) {
                  recordError(`Unknown station, line number ${lineNumber}, could not find station ${station.text}`);  
                  elementsFine = false;
                }
                if (this.layoutElements[station.text]) {
                  // station must of type station
                  if (this.layoutElements[station.text].type != 'station') {
                    recordError(`Unknown station, line number ${lineNumber}, ${station.text} is not a defined station`);  
                    elementsFine = false;
                  }
                }

                if (elementsFine) {
                  // add stop to train.timetable with its line number
                  this.layoutElements[train.text].timetable.push(
                    {
                      sortOrder:      sortOrder.number,
                      stationElement: station.text,
                      lineNumber:     lineNumber,                    
                    }
                  );
                }

              }
              else {
                recordError(`Syntax error, line number ${lineNumber}, malformed arguments, three arguments required for timetable`);
              }
            
              break;
          
            default:
              recordError(`Syntax error, line number ${lineNumber}, unknown action: ${operator}`);
              break;
          }

        }
        else {
          recordError(`Syntax error, line number ${lineNumber}, malformed statement, missing parenthesis`);
        }
      }
    }

    
    let trainKeys = Object.keys(this.filterLayoutElementsByType('train'));
    for (let trainKeyIndex = 0; trainKeyIndex < trainKeys.length; trainKeyIndex++) {
      let trainKey = trainKeys[trainKeyIndex];
      let train    = this.layoutElements[trainKey];

      // sort each train's timetable by sort order
      train.timetable.sort((firstStop, secondStop) => firstStop.sortOrder - secondStop.sortOrder);
      for (let timetableIndex = 0; timetableIndex < train.timetable.length; timetableIndex++) {
        let timetableStop = train.timetable[timetableIndex];

        this.elementListPanel[`timetable-${trainKeyIndex}-${timetableIndex}`] = { 
          name: `${trainKey}: Stop at station ${timetableStop.stationElement}`,
          type: 'timetable',
        };  
      }
      // check for train without placement
      if (!train.placement) {
        recordError(`Missing placement, line number ${train.lineNumber}, ${trainKey} is declared but never placed`);
      }
    }



    this.makeElementTree();

  }

  makeElementTree = () => {
    this.elementListUL.innerHTML = '';

    let getElementForName = (title) => {
      let listItemElement = document.createElement('li');

      listItemElement.textContent = title;
      listItemElement.className   = 'li-element-child';

      return listItemElement;
    }

    let makeHeaderForName = (title) => {
      let listItemElement = document.createElement('li');

      listItemElement.className   = 'li-element-header';
      listItemElement.textContent = title;

      this.elementListUL.append(listItemElement);
    };

    // error is first section with special red header
    if (this.errors.length > 0) {
      let listItemElement = document.createElement('li');

      listItemElement.className        = 'li-element-header';
      listItemElement.textContent      = `Errors (${this.errors.length})`;
      listItemElement.style.fontWeight = 'bold';
      listItemElement.style.color      = '#9933CC';

      this.elementListUL.append(listItemElement);

      for (let errorIndex = 0; errorIndex < this.errors.length; errorIndex++) {
        let error                = this.errors[errorIndex];
        let errorElement         = getElementForName(error);

        errorElement.style.color = 'red';

        this.elementListUL.append(errorElement);
      }
    }

    // track statuses is the second section 
    if (this.trackStatuses.length > 0) {
      let listItemElement = document.createElement('li');

      listItemElement.className        = 'li-element-header';
      listItemElement.textContent      = `Track Status`;
      listItemElement.style.fontWeight = 'bold';
      listItemElement.style.color      = '#e040a0';

      this.elementListUL.append(listItemElement);

      for (let trackStatusIndex = 0; trackStatusIndex < this.trackStatuses.length; trackStatusIndex++) {
        let trackStatus        = this.trackStatuses[trackStatusIndex];  // {text: 'foo', color: 'red'}
        let trackStatusElement = getElementForName(trackStatus.text);

        trackStatusElement.style.color = trackStatus.color;

        this.elementListUL.append(trackStatusElement);
      }
    }    

    let trains        = this.filterElementListByType('train');
    let tracks        = this.filterElementListByType('track');
    let switches      = this.filterElementListByType('switch');
    let stations      = this.filterElementListByType('station');
    let freights      = this.filterElementListByType('freight');
    let connections   = this.filterElementListByType('connection');
    let placements    = this.filterElementListByType('placement');
    let timetables    = this.filterElementListByType('timetable');

    let sections = [
      { name: 'Trains',       object: trains        },
      { name: 'Tracks',       object: tracks        },
      { name: 'Switches',     object: switches      },
      { name: 'Stations',     object: stations      },
      { name: 'Freight',      object: freights      },
      { name: 'Connections',  object: connections   },
      { name: 'Placements',   object: placements    },
      { name: 'Timetables',   object: timetables    },
    ];

    for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
      let section = sections[sectionIndex];

      makeHeaderForName(section.name);
      for (let element in section.object) {
        this.elementListUL.append(getElementForName(this.elementListPanel[element].name))
      }      
    }
  }

  writeLogLine = (messageText, isError = false) => {
    const timestampText    = new Date().toLocaleTimeString();
    const logLineText      = `[${timestampText}] ${isError ? 'ERROR: ' : ''}${messageText}\n`;
    
    this.logOutputElement.append(logLineText);
    this.logOutputElement.scrollTop = this.logOutputElement.scrollHeight;
  };

  clearLog = () => {
    this.logOutputElement.textContent = '';
  };

  loadExampleTrack = () => {
    let exampleTrackText = ``;
    exampleTrackText += `# elements\n`;
    exampleTrackText += `train("oreTrain")\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `track("T1", 23)\n`;
    exampleTrackText += `track("T2", 40)\n`;
    exampleTrackText += `track("T3", 8)\n`;
    exampleTrackText += `track("T4", 24)\n`;
    exampleTrackText += `track("T5", 38)\n`;
    exampleTrackText += `track("T6", 8)\n`;
    exampleTrackText += `track("T7", 16)\n`;
    exampleTrackText += `track("T8", 32)\n`;
    exampleTrackText += `track("T9", 21)\n`;
    exampleTrackText += `track("T10", 12)\n`;
    exampleTrackText += `track("T11", 12)\n`;
    exampleTrackText += `track("T12", 80)\n`;
    exampleTrackText += `switch("SW1")\n`;
    exampleTrackText += `switch("SW2")\n`;
    exampleTrackText += `switch("SW3")\n`;
    exampleTrackText += `switch("SW4")\n`;
    exampleTrackText += `station("S1")\n`;
    exampleTrackText += `station("S2")\n`;
    exampleTrackText += `freight("F1")\n`;
    exampleTrackText += `freight("F2")\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `# top loop\n`;
    exampleTrackText += `connection(T1.endTwo, T2.endTwo)\n`;
    exampleTrackText += `connection(SW1.left, T1.endOne)\n`;
    exampleTrackText += `connection(SW1.right, T2.endOne)\n`;
    exampleTrackText += `connection(SW1.base, T3.endOne)\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `# S1 with bypass\n`;
    exampleTrackText += `connection(T3.endTwo, SW3.base)\n`;
    exampleTrackText += `connection(SW3.left, T10.endOne)\n`;
    exampleTrackText += `connection(T10.endTwo, S1.output)\n`;
    exampleTrackText += `connection(S1.input, F1.endOne)\n`;
    exampleTrackText += `connection(F1.endTwo, T11.endOne)\n`;
    exampleTrackText += `connection(T11.endTwo, SW4.left)\n`;
    exampleTrackText += `connection(SW3.right, T12.endOne)\n`;
    exampleTrackText += `connection(T12.endTwo, SW4.right)\n`;
    exampleTrackText += `connection(SW4.base, T4.endOne)\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `# main line\n`;
    exampleTrackText += `connection(T4.endTwo, T5.endOne)\n`;
    exampleTrackText += `connection(T5.endTwo, T6.endOne)\n`;
    exampleTrackText += `connection(T6.endTwo, F2.endOne)\n`;
    exampleTrackText += `connection(F2.endTwo, S2.input)\n`;
    exampleTrackText += `connection(S2.output, T7.endOne)\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `# bottom loop\n`;
    exampleTrackText += `connection(T7.endTwo, SW2.base)\n`;
    exampleTrackText += `connection(SW2.left, T8.endOne)\n`;
    exampleTrackText += `connection(SW2.right, T9.endOne)\n`;
    exampleTrackText += `connection(T8.endTwo, T9.endTwo)\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `# oreTrain placement\n`;
    exampleTrackText += `placement(oreTrain, T5, T5.endOne)\n`;
    exampleTrackText += `\n`;
    exampleTrackText += `# oreTrain timetable\n`;
    exampleTrackText += `timetable(oreTrain, 10, S1)\n`;
    exampleTrackText += `timetable(oreTrain, 20, S2)\n`;
    self.trackDefinitionInput.value = exampleTrackText;
  };

  simulate = () => {

    // parse and check for errors before continuing 
    this.parseTrackDefinition();
    if (this.errors.length != 0) {
      this.trackStatuses.push(
        {
          text: 'Fix the errors above before simulating',
          color: 'var(--status-warning)'
        }
      );
      this.makeElementTree();
      return;
    }

    let trainKeys = Object.keys(this.filterLayoutElementsByType('train'));
    for (let trainKeyIndex = 0; trainKeyIndex < trainKeys.length; trainKeyIndex++) {
      let trainKey   = trainKeys[trainKeyIndex];
      let train      = this.layoutElements[trainKey];
      let simulation = train.simulation;

      // check for no stops
      if (train.timetable.length == 0) {
        this.trackStatuses.push(
          {
            text: `${trainKey} is parked on ${train.placement.trackElement}, no timetable stops`,
            color: 'var(--status-parked)'
          }
        );  
      }

      // check for one stop only
      if (train.timetable.length == 1) {
        this.trackStatuses.push(
          {
            text: `${trainKey} is parked on ${train.placement.trackElement}, needs at least two stops to run`,
            color: 'var(--status-parked)'
          }
        );
      }

      // simulate on timetables with 2 or more stops
      if (train.timetable.length > 1) {

        simulation.currentState = { 
          location: train.placement.trackElement, 
          entering: this.getReverseEndings(train.placement.facingEnding)[0] || ''
        };
        simulation.waypoints = [];
        simulation.errors    = [];
        simulation.legs      = [];

        this.writeLogLine(`simulation for train ${trainKey} current state ${JSON.stringify(simulation.currentState)}`);

        // add placement to waypoints
        simulation.waypoints.push(
          {
            location: train.placement.trackElement, 
            entering: this.getReverseEndings(train.placement.facingEnding)[0] || ''
          }
        );

        this.writeLogLine(`simulation for train ${trainKey} placement waypoint added ${JSON.stringify(simulation.waypoints[0])}`);

        // add each stop to waypoints
        for (let timetableIndex = 0; timetableIndex < train.timetable.length; timetableIndex++) {
          let timetableStop = train.timetable[timetableIndex];
          let waypoint = {
            location: timetableStop.stationElement, 
            entering: 'input'
          };

          simulation.waypoints.push(waypoint);

          this.writeLogLine(`simulation for train ${trainKey} timetable stop waypoint added ${JSON.stringify(waypoint)}`);
        }      
        // add first stop to waypoints
        simulation.waypoints.push(
          {
            location: train.timetable[0].stationElement, 
            entering: 'input'
          }
        );

        this.writeLogLine(`simulation for train ${trainKey} loop back to first stop added ${JSON.stringify(simulation.waypoints[simulation.waypoints.length - 1])}`);

        for (let waypointIndex = 0; waypointIndex < simulation.waypoints.length; waypointIndex++) {
          let waypoint = simulation.waypoints[waypointIndex];
          this.writeLogLine(`simulation for train ${trainKey} waypoint set ${JSON.stringify(waypoint)}`);
        }

        let pairIndex          = 0;
        let continueSimulation = true;
        let totalCost          = 0;

        while (pairIndex < simulation.waypoints.length - 1 && continueSimulation) {
          let pairStart       = simulation.waypoints[pairIndex];
          let pairDestination = simulation.waypoints[pairIndex + 1];
          let [err, legRoute] = this.findRoute(pairStart, pairDestination);

          if(err) {
            simulation.errors.push(err);
            this.trackStatuses.push(
              {
                text: `${trainKey} could not be simulated, ${err.message}`,
                color: 'var(--status-error)'
              }
            );
            continueSimulation = false;
          }
          else {
            if (legRoute.reachable) {
              simulation.legs.push(
                {
                  start:       pairStart,
                  destination: pairDestination,
                  cost:        legRoute.cost,
                  route:       legRoute.route
                }
              );
              totalCost += legRoute.cost;
            }
            else {
              this.trackStatuses.push(
                {
                  text: `${trainKey} can't get from ${pairStart.location} to ${pairDestination.location}. Destination unreachable.`,
                  color: 'var(--status-error)'
                }
              );
              continueSimulation = false;
            }
          }
          pairIndex++;
        }

        if (continueSimulation) {
          this.trackStatuses.push(
            {
              text: `${trainKey} all stops reachable, ${totalCost} m total`,
              color: 'var(--status-success)'
            }
          );
        }
      }
    }

    this.makeElementTree();  
  };


}

const trackNodes = new TrackNodes();

