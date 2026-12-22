export interface Range {
    start?: number;
    stop: number;
    step?: number;
}

export function range({start = 0, stop, step = 1}: Range): number[] {
    const numbers: number[] = [];
    for (let i = start; i < stop; i += step) {
        numbers.push(i);
    }
    return numbers;
}
