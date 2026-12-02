"""
sorting_algorithms.py
=====================
Six comparison-based sorting algorithms written from scratch (no built-in
sort is used anywhere), plus the is_sorted() checker required by Task 1.

Every sort works IN PLACE on the list it is given and also returns that list,
so it can be used either as   insertion_sort(A)   or   B = insertion_sort(A).

The pseudocode follows Cormen et al., "Introduction to Algorithms" (CLRS),
which is the version taught in class. Indices are 0-based (Python) instead of
the 1-based indices used in the book.

    Algorithm        Best          Average       Worst         Extra space
    ---------------  ------------  ------------  ------------  -----------
    Insertion Sort   O(n)          O(n^2)        O(n^2)        O(1)
    Bubble Sort      O(n)  (*)     O(n^2)        O(n^2)        O(1)
    Selection Sort   O(n^2)        O(n^2)        O(n^2)        O(1)
    Merge Sort       O(n log n)    O(n log n)    O(n log n)    O(n)
    Quick Sort       O(n log n)    O(n log n)    O(n^2)        O(log n) .. O(n) stack
    Heap Sort        O(n log n)    O(n log n)    O(n log n)    O(1)

    (*) with the "no swaps in this pass -> stop" early-exit flag.
"""


# ---------------------------------------------------------------------------
# Verification helper (Task 1.3)
# ---------------------------------------------------------------------------
def is_sorted(A):
    """Return True if A is in non-decreasing (ascending) order, else False.

    Runs in O(n): it checks every adjacent pair once.
    """
    for i in range(len(A) - 1):
        if A[i] > A[i + 1]:
            return False
    return True


# ---------------------------------------------------------------------------
# 1. Insertion Sort
# ---------------------------------------------------------------------------
def insertion_sort(A):
    """Insertion sort (CLRS INSERTION-SORT).

    A[0..i-1] is always sorted. Each new element `key` = A[i] is moved left
    past every larger element and dropped into its place.

    Best case  (already sorted): the while-loop never runs   -> O(n)
    Worst case (reverse sorted): key moves all the way left  -> O(n^2)
    """
    for i in range(1, len(A)):
        key = A[i]
        j = i - 1
        # Shift elements that are greater than key one position to the right.
        while j >= 0 and A[j] > key:
            A[j + 1] = A[j]
            j -= 1
        A[j + 1] = key
    return A


# ---------------------------------------------------------------------------
# 2. Bubble Sort
# ---------------------------------------------------------------------------
def bubble_sort(A):
    """Bubble sort with the early-exit flag.

    Each pass compares neighbours and swaps them if they are out of order, so
    the largest remaining element "bubbles" to the end. If a whole pass makes
    no swap, the array is already sorted and we stop.

    Best case  (already sorted): one pass, no swaps          -> O(n)
    Worst case (reverse sorted): every comparison is a swap  -> O(n^2)
    """
    n = len(A)
    for i in range(n - 1):
        swapped = False
        # After pass i, the last i elements are already in their final place.
        for j in range(n - 1 - i):
            if A[j] > A[j + 1]:
                A[j], A[j + 1] = A[j + 1], A[j]
                swapped = True
        if not swapped:
            break
    return A


# ---------------------------------------------------------------------------
# 3. Selection Sort
# ---------------------------------------------------------------------------
def selection_sort(A):
    """Selection sort.

    For each position i, scan the unsorted part A[i..n-1] for the minimum and
    swap it into position i. The scan always looks at every remaining
    element, so the number of comparisons is n(n-1)/2 for ANY input order.

    Best = average = worst -> O(n^2)  (but at most n-1 swaps)
    """
    n = len(A)
    for i in range(n - 1):
        min_index = i
        for j in range(i + 1, n):
            if A[j] < A[min_index]:
                min_index = j
        if min_index != i:
            A[i], A[min_index] = A[min_index], A[i]
    return A


# ---------------------------------------------------------------------------
# 4. Merge Sort
# ---------------------------------------------------------------------------
def merge(A, p, q, r):
    """CLRS MERGE: merge the sorted runs A[p..q] and A[q+1..r] back into A."""
    left = A[p:q + 1]        # copy of the left half  (n1 = q - p + 1 items)
    right = A[q + 1:r + 1]   # copy of the right half (n2 = r - q items)
    i = j = 0
    k = p
    # Repeatedly take the smaller front element of the two halves.
    # Using <= keeps equal elements in their original order (stable).
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            A[k] = left[i]
            i += 1
        else:
            A[k] = right[j]
            j += 1
        k += 1
    # Copy whatever is left over (only one of these loops does any work).
    while i < len(left):
        A[k] = left[i]
        i += 1
        k += 1
    while j < len(right):
        A[k] = right[j]
        j += 1
        k += 1


def merge_sort(A, p=0, r=None):
    """CLRS MERGE-SORT(A, p, r): divide in half, sort each half, merge.

    Recurrence T(n) = 2T(n/2) + Theta(n)  ->  Theta(n log n) for every input.
    Recursion depth is only about log2(n) (17 for n = 100,000).
    """
    if r is None:
        r = len(A) - 1
    if p < r:
        q = (p + r) // 2
        merge_sort(A, p, q)
        merge_sort(A, q + 1, r)
        merge(A, p, q, r)
    return A


# ---------------------------------------------------------------------------
# 5. Quick Sort  (last element as pivot, as taught in class)
# ---------------------------------------------------------------------------
def partition(A, p, r):
    """CLRS PARTITION (Lomuto scheme) using the LAST element A[r] as pivot.

    After the loop, A[p..i] <= pivot < A[i+1..r-1]. The pivot is then
    swapped into position i+1, which is its final sorted position.
    """
    pivot = A[r]
    i = p - 1
    for j in range(p, r):
        if A[j] <= pivot:
            i += 1
            A[i], A[j] = A[j], A[i]
    A[i + 1], A[r] = A[r], A[i + 1]
    return i + 1


def quick_sort(A, p=0, r=None):
    """CLRS QUICKSORT(A, p, r) with the last element as the pivot.

    Random input : pivots split the array roughly in half -> O(n log n),
                   recursion depth about 2*log2(n).
    Sorted or reverse-sorted input : the last element is always the largest
                   (or smallest), so one side of every split is EMPTY.
                   T(n) = T(n-1) + Theta(n) -> O(n^2), and the recursion goes
                   n levels deep. With Python's default recursion limit of
                   1000 this raises RecursionError once n reaches about 1000.
    """
    if r is None:
        r = len(A) - 1
    if p < r:
        q = partition(A, p, r)
        quick_sort(A, p, q - 1)
        quick_sort(A, q + 1, r)
    return A


# ---------------------------------------------------------------------------
# 6. Heap Sort
# ---------------------------------------------------------------------------
def max_heapify(A, heap_size, i):
    """CLRS MAX-HEAPIFY: let A[i] sink down until the subtree rooted at i is a
    max-heap. Children of i are 2i+1 and 2i+2 (0-based). O(log n)."""
    left = 2 * i + 1
    right = 2 * i + 2
    largest = i
    if left < heap_size and A[left] > A[largest]:
        largest = left
    if right < heap_size and A[right] > A[largest]:
        largest = right
    if largest != i:
        A[i], A[largest] = A[largest], A[i]
        max_heapify(A, heap_size, largest)


def build_max_heap(A):
    """CLRS BUILD-MAX-HEAP: heapify every internal node, bottom-up. O(n)."""
    n = len(A)
    for i in range(n // 2 - 1, -1, -1):
        max_heapify(A, n, i)


def heap_sort(A):
    """CLRS HEAPSORT.

    1. Build a max-heap, so the largest element is at A[0].
    2. Swap A[0] with the last element of the heap, shrink the heap by one,
       and restore the heap property with max_heapify. Repeat.

    n-1 extractions, each O(log n)  ->  O(n log n) for every input order.
    """
    build_max_heap(A)
    for end in range(len(A) - 1, 0, -1):
        A[0], A[end] = A[end], A[0]
        max_heapify(A, end, 0)
    return A


# ---------------------------------------------------------------------------
# Registry used by benchmark.py and demo.py (order = column order in tables)
# ---------------------------------------------------------------------------
ALGORITHMS = {
    "Insertion": insertion_sort,
    "Bubble": bubble_sort,
    "Selection": selection_sort,
    "Merge": merge_sort,
    "Quick": quick_sort,
    "Heap": heap_sort,
}
