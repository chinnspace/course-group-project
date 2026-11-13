/**
 * Node in a Singly Linked List.
 */
export class Node {
  /**
   * @param {any} data - The data payload (typically a Subject instance).
   * @param {Node|null} [next=null] - Reference to the next node.
   */
  constructor(data, next = null) {
    this.data = data;
    this.next = next;
  }

  /**
   * Alias for data when storing Subject objects.
   */
  get subject() {
    return this.data;
  }

  set subject(val) {
    this.data = val;
  }

  /**
   * Alias for data.
   */
  get value() {
    return this.data;
  }

  set value(val) {
    this.data = val;
  }
}

/**
 * Singly Linked List implementation for storing Subjects.
 */
export class LinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this.size = 0;
  }

  /**
   * Alias for size.
   */
  get length() {
    return this.size;
  }

  /**
   * Checks if the list is empty.
   * @returns {boolean}
   */
  isEmpty() {
    return this.size === 0;
  }

  /**
   * Appends an element to the end of the list in O(1) time.
   * @param {any} data - Subject or any data item.
   * @returns {LinkedList} this instance for chaining.
   */
  append(data) {
    const newNode = new Node(data);
    if (!this.head) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      this.tail.next = newNode;
      this.tail = newNode;
    }
    this.size++;
    return this;
  }

  /**
   * Alias for append (array-like push).
   * @param {any} data
   * @returns {LinkedList}
   */
  push(data) {
    return this.append(data);
  }

  /**
   * Prepends an element to the beginning of the list in O(1) time.
   * @param {any} data
   * @returns {LinkedList}
   */
  prepend(data) {
    const newNode = new Node(data, this.head);
    this.head = newNode;
    if (!this.tail) {
      this.tail = newNode;
    }
    this.size++;
    return this;
  }

  /**
   * Finds the first subject matching the predicate function.
   * @param {Function} predicate - (subject, index) => boolean
   * @returns {any|null} The data payload or null if not found.
   */
  find(predicate) {
    let current = this.head;
    let index = 0;
    while (current) {
      if (predicate(current.data, index)) {
        return current.data;
      }
      current = current.next;
      index++;
    }
    return null;
  }

  /**
   * Returns an array containing all items in the list.
   * @returns {Array}
   */
  toArray() {
    const result = [];
    let current = this.head;
    while (current) {
      result.push(current.data);
      current = current.next;
    }
    return result;
  }

  /**
   * Clears the linked list.
   */
  clear() {
    this.head = null;
    this.tail = null;
    this.size = 0;
  }

  /**
   * Makes the linked list iterable using for...of loops.
   */
  *[Symbol.iterator]() {
    let current = this.head;
    while (current) {
      yield current.data;
      current = current.next;
    }
  }
}

export default LinkedList;
