/** 0장부터 선택하는 손패 교환도 명시적으로 확정한다. 일반 단일 대상의 동작은 유지한다. */
export function isVariableTargetSelection(frame:{minTargets:number;maxTargets:number}|undefined){
 return !!frame&&frame.maxTargets>frame.minTargets&&(frame.minTargets>0||frame.maxTargets>1);
}
