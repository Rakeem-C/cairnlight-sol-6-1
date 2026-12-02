export function frameTiming(now,last){const elapsed=Math.max(.001,(now-last)/1000);return {elapsed,dt:Math.min(.05,elapsed)};}
