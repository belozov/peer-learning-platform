"""Synthetic D1 sensitivity check. No application imports or adjustable production weights."""
from fractions import Fraction
from itertools import permutations

# Both scenarios have the same factors by suffix. Index order also gives start order.
FACTORS = [
    (1, 1, 1), (0.5, 1, 0.5), (1, 1, 0.5), (1, 0, 1), (Fraction(1, 3), 1, 0.5),
    (0.5, 0, 0.5), (0.5, 1, 1), (0, 0, 1), (0, 1, 1), (0, 0, 0.5),
]
BASE = (40, 35, 25)


def order(weights):
    def points(index):
        return sum(Fraction(value) * weight for value, weight in zip(FACTORS[index - 1], weights))

    return sorted(range(1, 11), key=points, reverse=True)


if __name__ == '__main__':
    baseline = order(BASE)
    assert baseline == [1, 3, 7, 2, 4, 5, 9, 6, 8, 10]
    print('T G L | positions of 01 and 02 | changed positions | order')
    for shift in [(0, 0, 0), *permutations((10, -10, 0))]:
        weights = tuple(a + b for a, b in zip(BASE, shift))
        ranked = order(weights)
        changed = sum(a != b for a, b in zip(baseline, ranked))
        print(*weights, '|', ranked.index(1) + 1, ranked.index(2) + 1, '|', changed, '|', *ranked)
