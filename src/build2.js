import {mergeSort} from "./sorting.js";

const numbers = [5, 2, 9, 1, 5, 6];
const result = mergeSort (numbers,(a,b) => a-b);
console.log (result);
console.log(numbers);