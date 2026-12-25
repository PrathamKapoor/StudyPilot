import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packText,fitsMaterial,utf8Length,clipBytes,compactContext,MAX_EXPANDED,MAX_COMPRESSED} from '../src/budget.js';
test('compression preserves Unicode and whitespace losslessly',()=>{const original='निर्देश:   AVL tree\n'.repeat(1000),p=packText(original);assert.equal(p.text,original);assert.ok(p.data.length<p.originalBytes/5)});
test('both compressed and expanded limits are independently enforced',()=>{assert.equal(fitsMaterial([{data:new Uint8Array(MAX_COMPRESSED),originalBytes:1}],packText('x')),false);assert.equal(fitsMaterial([{data:new Uint8Array(1),originalBytes:MAX_EXPANDED}],packText('x')),false)});
test('Unicode context budget never splits characters',()=>{const text=clipBytes('A🐼नB',6);assert.equal(text,'A🐼');assert.ok(utf8Length(text)<=6);assert.equal(compactContext('a   b\n\n\n c'),'a b\n\n c')});
