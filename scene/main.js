// One program, two jobs: the scene (started by the listener with --session=…) and the window (everything else).
'use strict';
require(process.argv.some(a => a.startsWith('--session=')) ? './stage.js' : './app.js');
