import {readFile} from 'node:fs/promises';
import {reportVersion,verifySubmission} from './report-pack.mjs';

const path=process.argv[2];
if(!path)throw Error('Usage: node replay-report.mjs ICAAP_Report_Evidence.json');
const state=JSON.parse(await readFile(path,'utf8'));
const current=state.submissions?.at(-1);
if(state.version!==reportVersion||state.status!=='Approved pilot snapshot'||!current||
 state.events?.at(-1)?.action!=='Approve'||state.events.at(-1).role!=='Approver'||state.events.at(-1).hash!==current.hash)
 throw Error('The file is not an approved pilot evidence export from this version.');
for(const submission of state.submissions)await verifySubmission(submission);
console.log('Approved snapshot reproduced:',current.hash);
