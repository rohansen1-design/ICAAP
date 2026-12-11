import test from 'node:test';
import assert from 'node:assert/strict';
import {progressiveBic} from './op-risk-2027.mjs';
test('RBI progressive BIC boundaries and official illustration',()=>{
 for(const [bi,bucket,bic] of [[0,1,0],[8000,1,960],[8001,2,960.15],[240000,2,35760],[240001,3,35760.18],[350000,3,55560]]){
 const r=progressiveBic(bi);assert.equal(r.bucket,bucket);assert.ok(Math.abs(r.bic-bic)<1e-8);
 }
 assert.throws(()=>progressiveBic(-1));
});

import {lossMultiplierPreview} from './op-risk-2027.mjs';
test('ILM neutral, low and high loss sensitivity',()=>{
 const neutral=lossMultiplierPreview(1500,Array(10).fill(100));
 assert.equal(neutral.ilm,1);assert.equal(neutral.rwa,18750);
 assert.ok(lossMultiplierPreview(1500,Array(10).fill(0)).ilm<1);
 assert.ok(lossMultiplierPreview(1500,Array(10).fill(200)).ilm>1);
 assert.throws(()=>lossMultiplierPreview(1500,[100]));
 assert.throws(()=>lossMultiplierPreview(1500,Array(10).fill(-1)));
});
