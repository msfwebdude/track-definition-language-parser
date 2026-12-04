class TrackNodes {
  constructor() {
    this.errors            = [];
    this.commentPrefix     = '#';
    this.layoutElements    = {};
    this.layoutConnections = [];
    this.logOutputElement  = document.getElementById('logOutput');
    this.elementListUL     = document.getElementById('elementList');
    this.identifierPattern = /^[A-Za-z][A-Za-z0-9_]*$/;
  }

  parseTrackDefinition = (textArea) => {

    let lines           = textArea.value.split('\n');
    let connectionIndex = 0;

    const TERMINATORS = {
      "track":   ['endOne', 'endTwo'],
      "freight": ['endOne', 'endTwo'],
      "station": ['input',  'output'],
      "switch":  ['base',   'left', 'right'],
      "train":   []
    };

    this.errors         = [];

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
    this.layoutElements    = {};
    this.layoutConnections = [];

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      let line = lines[lineIndex].trim();
      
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
            case 'track':
            case 'train':
              let singularArgument = argArray[0];
              let cleanedArgument  = singularArgument.replace(/"/gi, '');

              if (cleanedArgument in this.layoutElements) {
                let priorElement = this.layoutElements[cleanedArgument];
                recordError(`Duplicate name, line number ${lineIndex + 1}, ${cleanedArgument} was already declared as a ${priorElement.type} on line ${priorElement.lineNumber}`);
              }
              else {
                if (isArgumentFormattedWell(singularArgument)) {
                  this.layoutElements[cleanedArgument] = { 
                    name:        cleanedArgument,
                    type:        operator,
                    lineNumber:  lineIndex + 1,
                    terminators: [...TERMINATORS[operator]]
                  };
                }
                else {
                  recordError(`Syntax error, line number ${lineIndex + 1}, malformed argument, bad quotes or name`);
                }
              }

              break;


            case 'connection':
              // connection must have two elements
              if (argArray.length == 2) {
                let endOne        = { text: argArray[0] };
                let endTwo        = { text: argArray[1] };
                let elementsExist = true;

                [ endOne.element, endOne.ending ] = endOne.text.split('.');
                [ endTwo.element, endTwo.ending ] = endTwo.text.split('.');

                // connection elements must exist in layout elements
                if (!(endOne.element in this.layoutElements)) {
                  recordError(`Unknown name, line number ${lineIndex + 1}, could not make connection, could not find element ${endOne.text}`);  
                  elementsExist = false;
                }
                if (!(endTwo.element in this.layoutElements)) {
                  recordError(`Unknown name, line number ${lineIndex + 1}, could not make connection, could not find element ${endTwo.text}`);  
                  elementsExist = false;
                }

                //TODO: check ending is a valid terminator

                if (endOne.element && endOne.ending && endTwo.element && endTwo.ending ) {
                  if (elementsExist) {
                    this.layoutConnections.push(
                      {
                        id:         connectionIndex,
                        endOne,
                        endTwo,
                        lineNumber: lineIndex + 1
                      }
                    );
                    connectionIndex++;
                    
                    // TODO: remove this section and update makeElementTree() 
                    let generatedId = ('00000000' + parseInt(Math.random() * 1e+10).toString(16)).slice(-8);
                    this.layoutElements[generatedId] = { 
                      name:       `Connection from ${endOne.ending} on ${endOne.element} to ${endTwo.ending} on ${endTwo.element}`,
                      type:       operator,
                      lineNumber: lineIndex + 1,
                    };   
                  }
                }
                else {
                  recordError(`Syntax error, line number ${lineIndex + 1}, malformed arguments, two arguments required for connection`);  
                }
              }
              else {
                recordError(`Syntax error, line number ${lineIndex + 1}, malformed arguments, two arguments required for connection`);
              }

              break;

            case 'placement':
              if (argArray.length == 3) {
                let train        = { text: argArray[0] };
                let track        = { text: argArray[1] };
                let pointingEnd  = { text: argArray[2] };
                let elementsFine = true;

                [ pointingEnd.element, pointingEnd.ending ] = pointingEnd.text.split('.');
                
                // elements must exist in layout elements
                if (!(train.text in this.layoutElements)) {
                  recordError(`Unknown train, line number ${lineIndex + 1}, could not find train ${train.text}`);  
                  elementsFine = false;
                }
                if (!(track.text in this.layoutElements)) {
                  recordError(`Unknown track, line number ${lineIndex + 1}, could not find track ${track.text}`);  
                  elementsFine = false;
                }
                if (this.layoutElements[train.text]) {
                  if (this.layoutElements[train.text].type != 'train') {
                    recordError(`Unknown train, line number ${lineIndex + 1}, ${train.text} is not a defined train`);  
                    elementsFine = false;
                  }
                }
                if (this.layoutElements[track.text]) {
                  if (this.layoutElements[track.text].type != 'track') {
                    recordError(`Unknown track, line number ${lineIndex + 1}, ${track.text} is not a defined track`);  
                    elementsFine = false;
                  }
                  if (this.layoutElements[track.text].terminators.indexOf(pointingEnd.ending) == -1){
                    recordError(`Unknown track ending, line number ${lineIndex + 1}, ${track.text} does not have an end of ${pointingEnd.ending}`);  
                    elementsFine = false;
                  }
                  if (track.text != pointingEnd.element) {
                    recordError(`Mismatch track and pointing direction, line number ${lineIndex + 1}, ${pointingEnd.text} is not an end of ${track.text}`);  
                    elementsFine = false;
                  }
                }

                if (elementsFine) {
                  let generatedId = ('00000000' + parseInt(Math.random() * 1e+10).toString(16)).slice(-8);
                  this.layoutElements[generatedId] = { 
                    name:       `Train on track ${track.text} facing ${pointingEnd.text}`,
                    type:       operator,
                    lineNumber: lineIndex + 1,
                  };   
                }
              }
              else {
                recordError(`Syntax error, line number ${lineIndex + 1}, malformed arguments, three arguments required for placement`);
              }
              break;

            case 'timetable':
              
              break;
          
            default:
              recordError(`Syntax error, line number ${lineIndex + 1}, unknown action: ${operator}`);
              break;
          }

        }
        else {
          recordError(`Syntax error, line number ${lineIndex + 1}, malformed statement, missing parenthesis`);
        }
      }
    }

    this.makeElementTree();

  }

  makeElementTree = () => {
    this.elementListUL.innerHTML = '';

    let filterObjectByType = (type) => {
      const allEntries      = Object.entries(this.layoutElements);
      const matchingEntries = allEntries.filter(
        ([elementName, elementDetails]) => elementDetails.type === type
      );

      return Object.fromEntries(matchingEntries);
    };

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

    let trains      = filterObjectByType('train');
    let tracks      = filterObjectByType('track');
    let switches    = filterObjectByType('switch');
    let stations    = filterObjectByType('station');
    let freights    = filterObjectByType('freight');
    let connections = filterObjectByType('connection');
    let placements  = filterObjectByType('placement');
    let timetables  = filterObjectByType('timetable');

    let sections = [
      { name: 'Trains',      object: trains      },
      { name: 'Tracks',      object: tracks      },
      { name: 'Switches',    object: switches    },
      { name: 'Stations',    object: stations    },
      { name: 'Freight',     object: freights    },
      { name: 'Connections', object: connections },
      { name: 'Placements',  object: placements  },
      { name: 'Timetables',  object: timetables  },
    ];

    for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
      let section = sections[sectionIndex];

      makeHeaderForName(section.name);
      for (let element in section.object) {
        this.elementListUL.append(getElementForName(this.layoutElements[element].name))
      }      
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

