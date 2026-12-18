import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCompletedLessonIds, resolvePolishLessonState } from '../src/lesson-progress.js';

test('starts with the first lesson for a new learner',()=>{
  assert.deepEqual(resolvePolishLessonState(),{lessonId:1,lessonStep:0,lessonActive:false});
});

test('moves to Ą after A is completed when no lesson is active',()=>{
  assert.deepEqual(resolvePolishLessonState({storedLessonId:'1',completedLessonIds:[1]}),{lessonId:2,lessonStep:0,lessonActive:false});
});

test('continues from the saved step of an unfinished lesson',()=>{
  assert.deepEqual(resolvePolishLessonState({storedLessonId:'2',storedStep:'3',storedActive:'1',completedLessonIds:[1]}),{lessonId:2,lessonStep:3,lessonActive:true});
});

test('restores the completion screen until the learner returns to the map',()=>{
  assert.deepEqual(resolvePolishLessonState({storedLessonId:'1',storedStep:'5',storedActive:'1',completedLessonIds:[1]}),{lessonId:1,lessonStep:5,lessonActive:true});
});

test('skips locked or already completed requested lessons',()=>{
  assert.deepEqual(resolvePolishLessonState({storedLessonId:'5',completedLessonIds:[]}),{lessonId:1,lessonStep:0,lessonActive:false});
  assert.deepEqual(resolvePolishLessonState({storedLessonId:'2',completedLessonIds:[1,2]}),{lessonId:3,lessonStep:0,lessonActive:false});
});

test('does not resume malformed storage values',()=>{
  assert.deepEqual(resolvePolishLessonState({storedLessonId:'NaN',storedStep:'-9',storedActive:'1',completedLessonIds:'bad'}),{lessonId:1,lessonStep:0,lessonActive:false});
});

test('keeps progress scoped to child profile storage keys',async()=>{
  const {CHILD_DATA_KEYS,profileStorageKey}=await import('../src/child-profiles.js');
  for(const key of ['psk-current-lesson','psk-lesson-step','psk-lesson-active']){
    assert.ok(CHILD_DATA_KEYS.includes(key));
    assert.equal(profileStorageKey('child-aaaaaaaa',key),'psk-child-profile:child-aaaaaaaa:'+key);
  }
});

test('normalizes legacy string completion IDs so the course map does not restart at lesson one',()=>{
  assert.deepEqual(normalizeCompletedLessonIds(['1','2',2,'0','999','bad'],51),[1,2]);
  assert.deepEqual(resolvePolishLessonState({
    storedLessonId:'1',
    completedLessonIds:normalizeCompletedLessonIds(['1','2'],51),
    lessonCount:51
  }),{lessonId:3,lessonStep:0,lessonActive:false});
});
