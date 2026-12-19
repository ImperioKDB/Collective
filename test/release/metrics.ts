export function percentile95(values: readonly number[]) {
  if (!values.length || values.some(v=>!Number.isFinite(v)||v<0)) throw Error('Invalid samples')
  const sorted=[...values].sort((a,b)=>a-b)
  return sorted[Math.ceil(sorted.length*.95)-1]
}
export function median(values: readonly number[]) {
  if (!values.length || values.some(v=>!Number.isFinite(v)||v<0)) throw Error('Invalid samples')
  const sorted=[...values].sort((a,b)=>a-b), middle=Math.floor(sorted.length/2)
  return sorted.length%2 ? sorted[middle] : (sorted[middle-1]+sorted[middle])/2
}
export const limits={coldMs:5000,idleBytes:250_000_000,cachedP95Ms:1000}
export type Trial = {
  coldMs:number; baselineBytes:number; idleBytes:number; incrementalBytes:number;
  warmReadsMs:number[]; cachedP95Ms:number; freshChecksMs:number[];
}
export function performancePass(trial:Trial) {
  return [trial.coldMs,trial.baselineBytes,trial.idleBytes,trial.incrementalBytes,trial.cachedP95Ms,...trial.warmReadsMs,...trial.freshChecksMs].every(v=>Number.isFinite(v)&&v>=0)&&
    trial.idleBytes-trial.baselineBytes===trial.incrementalBytes&&trial.warmReadsMs.length===20&&trial.freshChecksMs.length===2&&
    trial.coldMs<limits.coldMs&&trial.incrementalBytes>=0&&trial.incrementalBytes<limits.idleBytes&&
    trial.cachedP95Ms===percentile95(trial.warmReadsMs)&&trial.cachedP95Ms<limits.cachedP95Ms
}
