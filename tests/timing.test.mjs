import test from 'node:test';import assert from 'node:assert/strict';import {frameTiming} from '../src/timing.js';
test('slow-frame physics cap cannot inflate measured rendering performance',()=>{const t=frameTiming(2000,1000);assert.equal(t.dt,.05);assert.equal(t.elapsed,1);assert.equal(1/t.elapsed,1);});
