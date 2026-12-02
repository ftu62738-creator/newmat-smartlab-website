export const wrap = (value, period=6) => ((value%period)+period)%period;
export const smooth = value => {const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
export function filmPhase(time, slot=10, hold=6) {
  const base=Math.floor(time/slot), t=Math.max(0,Math.min(1,(time%slot-hold)/(slot-hold)));
  return wrap(base+t*t*t*(t*(t*6-15)+10));
}
export function shortestTurn(from, target) {
  let delta=wrap(target-from+3)-3;
  if(Math.abs(delta+3)<1e-8)delta=3;
  return delta;
}
export const reelTime = (phase, direction, secondsPerStage) => wrap(direction*phase)*secondsPerStage;
export const reelPhase = (time, direction, secondsPerStage) => wrap(direction*time/secondsPerStage);
export function turnSpeed(distance, progress, secondsPerStage) {
  const duration=.65+.22*distance;
  const remaining=distance*(1-progress);
  const enter=.72+.28*smooth(progress/.18);
  const leave=.30+.70*smooth(remaining/.20);
  return Math.max(.35,distance*secondsPerStage/duration*enter*leave);
}
