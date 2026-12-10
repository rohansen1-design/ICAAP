import {createPilotAccess} from './pilot-access.mjs';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const files=new Map([['/','index.html'],['/style.css','style.css'],['/ui.mjs','ui.mjs'],['/engine.mjs','engine.mjs'],['/demo.mjs','demo.mjs'],['/capital-buffer.mjs','capital-buffer.mjs'],['/fx.mjs','fx.mjs'],['/ccr.mjs','ccr.mjs'],['/integrated.html','integrated.html'],['/integrated-ui.mjs','integrated-ui.mjs'],['/integrated.mjs','integrated.mjs'],['/report-pack.mjs','report-pack.mjs'],['/report-view.mjs','report-view.mjs'],['/irrbb.mjs','irrbb.mjs'],['/coverage-register.mjs','coverage-register.mjs'],['/integrated-irs.mjs','integrated-irs.mjs'],['/irs-set.mjs','irs-set.mjs'],['/irs-portfolio.mjs','irs-portfolio.mjs'],['/integrated-forward.mjs','integrated-forward.mjs'],['/integrated-demo.mjs','integrated-demo.mjs']]);
files.set('/pilot.html','pilot.html');
files.set('/pilot-ui.mjs','pilot-ui.mjs');
files.set('/regulatory-engine/eligible-capital.mjs','regulatory-engine/eligible-capital.mjs');
files.set('/regulatory-engine/npa.mjs','regulatory-engine/npa.mjs');
files.set('/regulatory-engine/npa-shock.mjs','regulatory-engine/npa-shock.mjs');
files.set('/regulatory-engine/npa-targets.mjs','regulatory-engine/npa-targets.mjs');
files.set('/regulatory-engine/restructured-shock.mjs','regulatory-engine/restructured-shock.mjs');
files.set('/regulatory-engine/collateral-shock.mjs','regulatory-engine/collateral-shock.mjs');
files.set('/regulatory-engine/rating-shock.mjs','regulatory-engine/rating-shock.mjs');
files.set('/regulatory-engine/single-name-shock.mjs','regulatory-engine/single-name-shock.mjs');
files.set('/regulatory-engine/group-default-shock.mjs','regulatory-engine/group-default-shock.mjs');
files.set('/regulatory-engine/segment-default-shock.mjs','regulatory-engine/segment-default-shock.mjs');
files.set('/regulatory-engine/fx-market-stress.mjs','regulatory-engine/fx-market-stress.mjs');
files.set('/regulatory-engine/ir-market-stress.mjs','regulatory-engine/ir-market-stress.mjs');
files.set('/regulatory-engine/equity-market.mjs','regulatory-engine/equity-market.mjs');
files.set('/regulatory-engine/liquidity-stress.mjs','regulatory-engine/liquidity-stress.mjs');
files.set('/regulatory-engine/capital-liquidity.mjs','regulatory-engine/capital-liquidity.mjs');
files.set('/regulatory-engine/margin-lookback.mjs','regulatory-engine/margin-lookback.mjs');
files.set('/regulatory-engine/margin-replay.mjs','regulatory-engine/margin-replay.mjs');
files.set('/regulatory-engine/rule-applicability.mjs','regulatory-engine/rule-applicability.mjs');
files.set('/april-2027.html','april-2027.html');
files.set('/april-2027-ui.mjs','april-2027-ui.mjs');
files.set('/april-2027.mjs','april-2027.mjs');
files.set('/credit-2027-samples/portfolio.mjs','credit-2027-samples/portfolio.mjs');
files.set('/regulatory-engine/credit-2027.mjs','regulatory-engine/credit-2027.mjs');
files.set('/regulatory-engine/fx-2027.mjs','regulatory-engine/fx-2027.mjs');
files.set('/regulatory-engine/fx-options-2027.mjs','regulatory-engine/fx-options-2027.mjs');
files.set('/regulatory-engine/op-risk-2027.mjs','regulatory-engine/op-risk-2027.mjs');
files.set('/regulatory-engine/ccr-2027.mjs','regulatory-engine/ccr-2027.mjs');
files.set('/regulatory-engine/cva-2027.mjs','regulatory-engine/cva-2027.mjs');
files.set('/regulatory-engine/equity-2027.mjs','regulatory-engine/equity-2027.mjs');
const origin='http://127.0.0.1:8822';
const pilot=await createPilotAccess(process.env.ICAAP_PILOT_DATA||fileURLToPath(new URL('./pilot-data-v32/',import.meta.url)),origin);
const types={html:'text/html',css:'text/css',mjs:'text/javascript'};
createServer(async(req,res)=>{
 const path=(req.url||'/').split('?')[0],file=files.get(path);
 if(path.startsWith('/pilot-api/'))return pilot(req,res,path);
 if((req.method!=='GET'&&req.method!=='HEAD')||!file){res.writeHead(404).end();return;}
 try{
  const data=await readFile(new URL(file,import.meta.url));
  res.writeHead(200,{'Content-Type':types[file.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
  res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(500).end();}
}).listen(8822,'127.0.0.1',()=>console.log('Open http://127.0.0.1:8822/'));
