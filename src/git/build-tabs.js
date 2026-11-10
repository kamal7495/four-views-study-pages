// Adds the Gerrit review Sequence tab to the Git and Gerrit page, starting from git-base.html (the page before any embedded view).
var fs=require('fs'),path=require('path');
var src=fs.readFileSync(path.join(__dirname,'git-base.html'),'utf8');
src=require('../embed/embed.js')(src,{view:'sequence',key:'flow',label:'Flow',afterTab:'tab-build',
  json:path.join(__dirname,'sequence.json'),heading:'Flow',
  lead:'One change through Gerrit, message by message: Change-Id, patchsets, CI and reviewer votes, a rebase and submit. Predict who acts next, or open the full sequence diagram. Built with the NthView Sequence view.'});
fs.writeFileSync(path.resolve(__dirname,'..','..','git-and-gerrit-in-four-views.html'),src);
console.log('wrote git-and-gerrit-in-four-views.html',src.length,'bytes');
