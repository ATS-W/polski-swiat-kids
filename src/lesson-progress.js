const DEFAULT_LESSON_COUNT=32;

export function normalizeCompletedLessonIds(value,lessonCount=DEFAULT_LESSON_COUNT) {
  if(!Array.isArray(value)) return [];
  return [...new Set(value.map(Number).filter(id=>Number.isSafeInteger(id)&&id>=1&&id<=lessonCount))].sort((a,b)=>a-b);
}

export function resolvePolishLessonState({
  storedLessonId,
  storedStep,
  storedActive,
  completedLessonIds=[],
  lessonCount=DEFAULT_LESSON_COUNT
}={}) {
  const completed=new Set(normalizeCompletedLessonIds(completedLessonIds,lessonCount));
  const requested=Number(storedLessonId);
  const step=Number(storedStep);
  const active=storedActive===true||storedActive==='1';
  const validRequested=Number.isInteger(requested)&&requested>=1&&requested<=lessonCount;
  if(validRequested&&(requested===1||completed.has(requested-1))&&(active||!completed.has(requested))){
    return {lessonId:requested,lessonStep:Number.isInteger(step)&&step>=0?step:0,lessonActive:active};
  }
  const next=Array.from({length:lessonCount},(_,index)=>index+1)
    .find(id=>!completed.has(id)&&(id===1||completed.has(id-1)));
  return {lessonId:next??lessonCount,lessonStep:0,lessonActive:false};
}
