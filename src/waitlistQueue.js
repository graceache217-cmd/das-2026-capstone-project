export class Queue {
    #head = null;
    #tail = null;
    #size = 0;

    enqueue(value) {
        const node = {
            value,
            next: null
        };

        if (this.#tail === null) {
            this.#head = node;
            this.#tail = node;
        } else {
            this.#tail.next = node;
            this.#tail = node;
        }

        this.#size++;
    }

    dequeue() {
        if (this.#head === null) {
            return undefined;
        }

        const value = this.#head.value;

        this.#head = this.#head.next;
        this.#size--;

        if (this.#head === null) {
            this.#tail = null;
        }

        return value;
    }

    peek() {
        return this.#head?.value;
    }

    get size() {
        return this.#size;
    }

    isEmpty() {
        return this.#size === 0;
    }
}