import test from 'node:test';
import assert from 'node:assert/strict';
import {getGuideBySlug} from '../text/lib/guides';
test('guide lookup accepts only known local slugs',()=>{
 for(const slug of ['../../outside','..\\outside','%2e%2e%2foutside','missing-guide'])assert.equal(getGuideBySlug(slug),null);
});
