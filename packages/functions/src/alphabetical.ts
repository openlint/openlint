import { isObject } from 'lodash';
import { createRulesetFunction } from '@openlint/openlint-core';
import { printValue } from '@openlint/openlint-runtime';

import { optionSchemas } from './optionSchemas';

export type Options = {
  /** if sorting array of objects, which key to use for comparison */
  keyedBy?: string;
} | null;

const compare = (a: unknown, b: unknown): number => {
  if ((typeof a === 'number' || Number.isNaN(Number(a))) && (typeof b === 'number' || !Number.isNaN(Number(b)))) {
    return Math.sign(Number(a) - Number(b));
  }

  if (typeof a !== 'string' || typeof b !== 'string') {
    return 0;
  }

  return a.localeCompare(b);
};

const getUnsortedItems = <T>(arr: T[], compareFn: (a: T, B: T) => number): null | [number, number] => {
  for (let i = 0; i < arr.length - 1; i += 1) {
    if (compareFn(arr[i], arr[i + 1]) >= 1) {
      return [i, i + 1];
    }
  }

  return null;
};

function isStringOrNumber(maybeStringOrNumber: unknown): maybeStringOrNumber is string | number {
  return typeof maybeStringOrNumber === 'string' || typeof maybeStringOrNumber === 'number';
}

function isValidArray(arr: unknown[]): arr is (number | string)[] {
  return arr.every(isStringOrNumber);
}

export default createRulesetFunction<Record<string, unknown> | unknown[], Options>(
  {
    input: {
      type: ['object', 'array'],
    },
    options: optionSchemas.alphabetical,
  },
  function alphabetical(targetVal, opts, { path, documentInventory }) {
    let targetArray: unknown[];

    if (Array.isArray(targetVal)) {
      targetArray = targetVal;
    } else {
      targetArray = Object.keys(
        documentInventory.findAssociatedItemForPath(path, true)?.document.trapAccess<typeof targetVal>(targetVal) ??
          targetVal,
      );
    }

    if (targetArray.length < 2) {
      return;
    }

    const keyedBy = opts?.keyedBy;

    if (keyedBy !== void 0) {
      const _targetArray: (string | number)[] = [];
      for (const item of targetArray) {
        if (!isObject(item) || Array.isArray(item)) {
          return [
            {
              message: '#{{print("property")}}must be an object',
            },
          ];
        }

        _targetArray.push((item as Record<string, string | number>)[keyedBy]);
      }

      targetArray = _targetArray;
    }

    if (!isValidArray(targetArray)) {
      return [
        {
          message: '#{{print("property")}}must be one of the allowed types: number, string',
        },
      ];
    }

    const unsortedItems = getUnsortedItems(targetArray, compare);

    if (unsortedItems != null) {
      return [
        {
          ...(keyedBy === void 0
            ? {
                path: [...path, Array.isArray(targetVal) ? unsortedItems[0] : targetArray[unsortedItems[0]]],
              }
            : null),
          message:
            keyedBy !== void 0
              ? 'properties must follow the alphabetical order'
              : `${printValue(targetArray[unsortedItems[0]])} must be placed after ${printValue(
                  targetArray[unsortedItems[1]],
                )}`,
        },
      ];
    }

    return;
  },
);
