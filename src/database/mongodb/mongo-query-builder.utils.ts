import type { SortDirection } from 'mongodb';
import { ObjectId } from 'mongodb';

import isPlainObject from '../../utils/object/is-plain-object';

export interface IFieldsObject {
  [key: string]: number
}

export interface ISortObject {
  [key: string]: SortDirection
}

export interface IMongoUpdate {
  $set?: Record<string, unknown>
  $unset?: Record<string, true>
}

/**
 * Parses a page query parameter into a positive integer.
 *
 * @param value - Page number as a string or number. Defaults to `1`.
 * @returns Parsed page number or `1` if the value is invalid.
 *
 * @example
 * parsePage('10') // => 10
 * parsePage(10) // => 10
 * parsePage('abc') // => 1
 * parsePage(0) // => 1
 */
export function parsePage(value: string | number = 1): number {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : value;

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * Parses a page size query parameter into a positive integer.
 *
 * @param value - Number of records per page. Defaults to `10`.
 * @returns Parsed page size or `10` if the value is invalid.
 *
 * @example
 * parsePageSize('10') // => 10
 * parsePageSize(10) // => 10
 * parsePageSize('abc') // => 10
 * parsePageSize(0) // => 10
 */
export function parsePageSize(value: string | number = 10): number {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : value;

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 10;
}

/**
 * Calculates the number of records to skip for pagination.
 *
 * @param currentPage - Current page number.
 * @param pageSize - Number of records per page.
 * @returns Number of records to skip.
 *
 * @example
 * calculateSkip(1, 10) // => 0
 * calculateSkip(2, 10) // => 10
 * calculateSkip(3, 10) // => 20
 */
export function calculateSkip(currentPage: string | number, pageSize: string | number): number {
  return (parsePage(currentPage) - 1) * parsePageSize(pageSize);
}

/**
 * Converts a comma-separated or space-separated field string
 * into a MongoDB projection object.
 *
 * Supports either inclusion or exclusion projections.
 * Excluded fields cannot be combined with included fields,
 * except for MongoDB's special `_id` field.
 *
 * @param value - Comma-separated or space-separated field names to include.
 * @param excludedFields - Field names to exclude.
 * @returns MongoDB projection object.
 *
 * @example
 * parseProjection('name, address')
 * // => { name: 1, address: 1 }
 *
 * parseProjection('', ['password', 'token'])
 * // => { password: 0, token: 0 }
 *
 * parseProjection('name, address', ['_id'])
 * // => { name: 1, address: 1, _id: 0 }
 */
export function parseProjection(value = '', excludedFields: string[] = []): IFieldsObject {
  const includedFields = parseFieldList(value);
  const normalizedExcludedFields = excludedFields.map((field) => field.trim()).filter(Boolean);

  if (includedFields.length > 0 && normalizedExcludedFields.some((field) => field !== '_id')) {
    throw new Error('Cannot mix inclusion and exclusion fields in MongoDB projection');
  }

  const projection = createProjection(includedFields);

  return excludeFields(projection, normalizedExcludedFields);
}

/**
 * Converts a comma-separated or space-separated string into an array of field names.
 *
 * @param value - String containing field names.
 * @returns Array of trimmed, non-empty field names.
 *
 * @example
 * parseFieldList('name, address')
 * // => ['name', 'address']
 *
 * parseFieldList('name address')
 * // => ['name', 'address']
 *
 * parseFieldList(' name, address ')
 * // => ['name', 'address']
 */
export function parseFieldList(value: string): string[] {
  return value
    .split(/[,\s]+/)
    .map((field) => field.trim())
    .filter(Boolean);
}

/**
 * Creates a MongoDB projection object from an array of field names.
 *
 * @param fields - Array of field names.
 * @param value - Projection value assigned to each field. Defaults to `1`.
 * @returns MongoDB projection object.
 *
 * @example
 * createProjection(['name', 'address'])
 * // => { name: 1, address: 1 }
 *
 * createProjection(['name', 'address'], 0)
 * // => { name: 0, address: 0 }
 */
export function createProjection(fields: string[], value = 1): IFieldsObject {
  const projection: IFieldsObject = {};

  for (const field of fields) {
    const name = field.trim();

    if (name) {
      projection[name] = value;
    }
  }

  return projection;
}

/**
 * Creates a MongoDB sort object from an array of field names.
 *
 * A field prefixed with `-` is sorted in descending order.
 * Fields without a prefix are sorted in ascending order.
 *
 * @param fields - Array of field names with optional negative prefixes.
 * @returns MongoDB sort object.
 *
 * @example
 * createSort(['-firstName', 'lastName', 'created_at'])
 * // => { firstName: -1, lastName: 1, created_at: 1 }
 */
export function createSort(fields: string[]): Record<string, 1 | -1> {
  return fields.reduce(
    (sortObject, field) => {
      const trimmedField = field.trim();
      const descending = trimmedField.startsWith('-');
      const fieldName = descending ? trimmedField.slice(1).trim() : trimmedField;

      if (fieldName) {
        sortObject[fieldName] = descending ? -1 : 1;
      }

      return sortObject;
    },
    {} as Record<string, 1 | -1>,
  );
}

/**
 * Excludes specified fields from a MongoDB projection object.
 *
 * Modifies the original projection object by assigning `0`
 * to each excluded field.
 *
 * @param projection - MongoDB projection object to modify.
 * @param fields - Array of field names to exclude.
 * @returns The modified projection object.
 *
 * @example
 * excludeFields({ name: 1, address: 1 }, ['_id'])
 * // => { name: 1, address: 1, _id: 0 }
 */
export function excludeFields(projection: IFieldsObject, fields: string[]): IFieldsObject {
  for (const field of fields) {
    const name = field.trim();

    if (name) {
      projection[name] = 0;
    }
  }

  return projection;
}

/**
 * Parses a comma-separated field string into a MongoDB sort object.
 *
 * A field prefixed with `-` is sorted in descending order.
 * Fields without a prefix are sorted in ascending order.
 *
 * @param value - Comma-separated field names with optional negative prefixes.
 * @returns MongoDB sort object.
 *
 * @example
 * parseSort('name, -createdAt')
 * // => { name: 1, createdAt: -1 }
 *
 * parseSort('-createdAt, name')
 * // => { createdAt: -1, name: 1 }
 */
export function parseSort(value: string): ISortObject {
  const fields = parseFieldList(value);

  return fields.reduce<ISortObject>((sortObject, field) => {
    const descending = field.startsWith('-');
    const fieldName = descending ? field.slice(1).trim() : field;

    if (fieldName) {
      sortObject[fieldName] = descending ? -1 : 1;
    }

    return sortObject;
  }, {});
}

/**
 * Adds a case-insensitive regex filter to the filters array if a value is provided.
 *
 * @param filters - An array of MongoDB filter objects to be modified.
 * @param field - The field name to apply the regex on.
 * @param value - The string value to search for (optional). If empty or only whitespace, no filter is added.
 *
 * @example
 * const filters: Record<string, unknown>[] = []
 *
 * addRegexFilter(filters, 'name', 'john')
 *
 * // Result:
 * // [{ name: { $regex: 'john', $options: 'i' } }]
 */
export const addRegexFilter = (filters: Record<string, unknown>[], field: string, value?: string) => {
  if (value?.trim()) {
    filters.push({ [field]: { $regex: value.trim(), $options: 'i' } });
  }
};

/**
 * Adds an exact-match filter when the value is not null, undefined, or an empty string.
 * String values are trimmed before being added to the filters array.
 *
 * @template T - The type of the filter value.
 * @param filters - The array of MongoDB filter conditions.
 * @param field - The field name to filter by.
 * @param value - The value to match exactly. Null, undefined, and empty strings are ignored.
 */
export const addExactFilter = <T>(
  filters: Record<string, unknown>[],
  field: string,
  value?: T | null,
): void => {
  if (value === undefined || value === null) {
    return;
  }

  if (typeof value === 'string' && !value.trim()) {
    return;
  }

  filters.push({
    [field]: typeof value === 'string' ? value.trim() : value,
  });
};

/**
 * Adds an exact-match ObjectId filter when the provided value is a valid ObjectId.
 * The value is trimmed before validation and converted to a MongoDB ObjectId.
 * Invalid, null, undefined, and empty values are ignored.
 *
 * @param filters - The array of MongoDB filter conditions.
 * @param field - The field name to filter by.
 * @param value - The string representation of the ObjectId.
 */
export const addObjectIdFilter = (
  filters: Record<string, unknown>[],
  field: string,
  value?: string,
): void => {
  if (!value?.trim()) return;

  if (!ObjectId.isValid(value.trim())) return;

  addExactFilter(
    filters,
    field,
    new ObjectId(value.trim()),
  );
};

/**
 * Parses a boolean value from a string or boolean input.
 *
 * - Accepts `true` / `false` booleans directly.
 * - Converts string values `"true"` and `"false"` to booleans.
 * - Returns `undefined` for any other value.
 *
 * @param value - A boolean or a string representation of a boolean.
 * @returns `true`, `false`, or `undefined` if the value cannot be parsed.
 *
 * @example
 * parseBoolean(true)       // true
 * parseBoolean('true')     // true
 * parseBoolean('false')    // false
 * parseBoolean('invalid')  // undefined
 * parseBoolean()           // undefined
 */
export const parseBoolean = (value?: string | boolean): boolean | undefined => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }

  return undefined;
};

/**
 * Adds a boolean exact-match filter to the filters array.
 *
 * The filter is only added if the value can be successfully parsed
 * into a boolean (`true` or `false`).
 *
 * @param filters - An array of MongoDB filter objects to be modified.
 * @param field - The field name to match.
 * @param value - A boolean or string (`"true"` / `"false"`) to match.
 *
 * @example
 * const filters: Record<string, unknown>[] = []
 *
 * addBooleanFilter(filters, 'is_active', 'true')
 * addBooleanFilter(filters, 'is_verified', false)
 *
 * // Result:
 * // [
 * //   { is_active: true },
 * //   { is_verified: false }
 * // ]
 */
export const addBooleanFilter = (
  filters: Record<string, unknown>[],
  field: string,
  value?: string | boolean,
) => {
  const parsed = parseBoolean(value);

  if (parsed !== undefined) {
    filters.push({ [field]: parsed });
  }
};

/**
 * Adds a MongoDB date range filter (`$gte` / `$lte`) to the filters array.
 *
 * The filter is only added if at least one of `value_from` or `value_to`
 * is provided and non-empty.
 *
 * @param filters - An array of MongoDB filter objects to be modified.
 * @param field - The date field name to apply the range filter on.
 * @param value_from - The start date (inclusive) as a string.
 * @param value_to - The end date (inclusive) as a string.
 *
 * @example
 * const filters: Record<string, unknown>[] = []
 *
 * addDateRangeFilter(filters, 'created_at', '2026-01-01', '2026-12-31')
 *
 * // Result:
 * // [
 * //   {
 * //     created_at: {
 * //       $gte: new Date('2026-01-01'),
 * //       $lte: new Date('2026-12-31')
 * //     }
 * //   }
 * // ]
 *
 * @example
 * const filters: Record<string, unknown>[] = []
 *
 * addDateRangeFilter(filters, 'created_at', '2026-01-01')
 *
 * // Result:
 * // [{ created_at: { $gte: new Date('2026-01-01') } }]
 */
export const addDateRangeFilter = (filters: Record<string, unknown>[], field: string, value_from?: string, value_to?: string) => {
  if (value_from?.trim() || value_to?.trim()) {
    const range: Record<string, unknown> = {};
    if (value_from?.trim()) {
      range['$gte'] = new Date(value_from?.trim());
    }
    if (value_to?.trim()) {
      range['$lte'] = new Date(value_to?.trim());
    }
    filters.push({ [field]: range });
  }
};

/**
 * Adds a numeric filter to the filters array based on comparison operators or a single value.
 *
 * Accepts expressions like `">10<20"`, `"<=15"`, `"=5"` or `"50"` (interpreted as equality).
 *
 * @param filters - An array of MongoDB filter objects to be modified.
 * @param field - The field name to apply the numeric comparison on.
 * @param value - A string representing the numeric comparison(s).
 *
 * @example
 * const filters: Record<string, unknown>[] = []
 *
 * addNumberFilter(filters, 'age', '>=18<65')
 * addNumberFilter(filters, 'score', '90')
 *
 * // Result:
 * // [
 * //   { age: { $gte: 18, $lt: 65 } },
 * //   { score: 90 }
 * // ]
 */
export const addNumberFilter = (filters: Record<string, unknown>[], field: string, value?: string) => {
  if (typeof value !== 'string' || value.trim() === '') return;

  const constraints = parseComparisons(value);
  const mongoFilter: Record<string, number> = {};

  if (constraints.eq !== undefined) {
    filters.push({ [field]: constraints.eq });
    return;
  }

  if (constraints.gt !== undefined) mongoFilter['$gt'] = constraints.gt;
  if (constraints.gte !== undefined) mongoFilter['$gte'] = constraints.gte;
  if (constraints.lt !== undefined) mongoFilter['$lt'] = constraints.lt;
  if (constraints.lte !== undefined) mongoFilter['$lte'] = constraints.lte;

  if (Object.keys(mongoFilter).length > 0) {
    filters.push({ [field]: mongoFilter });
  }
};

/**
 * Parses a string expression into MongoDB-style numeric comparison operators.
 *
 * Supported formats:
 * - `"50"` → `{ eq: 50 }`
 * - `">10"` → `{ gt: 10 }`
 * - `"<=15"` → `{ lte: 15 }`
 * - `">=5<20"` → `{ gte: 5, lt: 20 }`
 *
 * Constraints:
 * - Only one lower-bound (`>` or `>=`) and one upper-bound (`<` or `<=`) operator are allowed.
 * - Returns an empty object for malformed or ambiguous expressions.
 *
 * @param expr - A string representing numeric comparisons.
 * @returns An object with numeric comparison constraints.
 *
 * @example
 * parseComparisons('50')
 * // { eq: 50 }
 *
 * parseComparisons('>10')
 * // { gt: 10 }
 *
 * parseComparisons('>=5<20')
 * // { gte: 5, lt: 20 }
 *
 * parseComparisons('<=15')
 * // { lte: 15 }
 *
 * parseComparisons('invalid')
 * // {}
 *
 * @throws Will throw an API error if the input format is invalid or has duplicate bounds.
 */
export const parseComparisons = (
  expr: string,
): {
  gt?: number
  gte?: number
  lt?: number
  lte?: number
  eq?: number
} => {
  if (typeof expr !== 'string') return {};

  const cleanedExpr = expr.replace(/\s+/g, '');

  // pure number (int or decimal)
  if (/^-?\d+(?:\.\d+)?$/.test(cleanedExpr)) {
    const value = Number(cleanedExpr);
    return Number.isNaN(value) ? {} : { eq: value };
  }

  const regex = /(<=|>=|<|>)(-?\d+(?:\.\d+)?)/g;
  const result: Record<string, number> = {};
  let matchedStr = '';
  let hasLowerBound = false;
  let hasUpperBound = false;

  let match;
  while ((match = regex.exec(cleanedExpr)) !== null) {
    const [full, operator, valueStr] = match;
    const value = Number(valueStr);
    if (Number.isNaN(value)) return {};

    matchedStr += full;

    switch (operator) {
    case '>':
    case '>=':
      if (hasLowerBound) return {};
      result[operator === '>' ? 'gt' : 'gte'] = value;
      hasLowerBound = true;
      break;

    case '<':
    case '<=':
      if (hasUpperBound) return {};
      result[operator === '<' ? 'lt' : 'lte'] = value;
      hasUpperBound = true;
      break;
    }
  }

  // malformed input → silent fail
  if (matchedStr !== cleanedExpr) return {};

  return result;
};

/**
 * Builds a MongoDB update document from input data.
 *
 * Nested plain objects are recursively flattened into dot-notation paths.
 * Arrays and other non-plain objects are treated as complete values and
 * assigned using `$set`.
 *
 * Explicit dot-notation keys can be used to update individual nested fields
 * or array indexes without replacing the entire array.
 *
 * Value handling:
 * - `undefined`: Ignored; the existing field remains unchanged.
 * - `null`: Added to `$unset` to remove the existing field.
 * - Plain object: Recursively flattened into dot-notation paths.
 * - Array: Added to `$set` as a complete array.
 * - Other values: Added to `$set`.
 *
 * @param rawInput - Input data to convert into MongoDB update operations.
 * @returns MongoDB update document containing `$set` and/or `$unset`.
 * Returns an empty object when there are no applicable updates.
 *
 * @example
 * // Update primitive and nested fields.
 * buildUpdateData({
 *   name: 'John',
 *   profile: {
 *     city: 'Surabaya',
 *     postal_code: '60123',
 *   },
 * });
 *
 * // Returns:
 * {
 *   $set: {
 *     name: 'John',
 *     'profile.city': 'Surabaya',
 *     'profile.postal_code': '60123',
 *   },
 * }
 *
 * @example
 * // Replace an entire array.
 * buildUpdateData({
 *   tags: ['developer', 'admin'],
 * });
 *
 * // Returns:
 * {
 *   $set: {
 *     tags: ['developer', 'admin'],
 *   },
 * }
 *
 * @example
 * // Update a specific array index without replacing the entire array.
 * buildUpdateData({
 *   'tags.500': 'admin',
 * });
 *
 * // Returns:
 * {
 *   $set: {
 *     'tags.500': 'admin',
 *   },
 * }
 *
 * @example
 * // Update a nested property inside an array.
 * buildUpdateData({
 *   'tasks.500.completed': true,
 * });
 *
 * // Returns:
 * {
 *   $set: {
 *     'tasks.500.completed': true,
 *   },
 * }
 *
 * @example
 * // Remove fields using null values.
 * buildUpdateData({
 *   department_id: null,
 *   profile: {
 *     avatar: null,
 *   },
 * });
 *
 * // Returns:
 * {
 *   $unset: {
 *     department_id: true,
 *     'profile.avatar': true,
 *   },
 * }
 *
 * @example
 * // Ignore undefined values.
 * buildUpdateData({
 *   name: undefined,
 *   email: undefined,
 * });
 *
 * // Returns:
 * {}
 *
 * @example
 * // Preserve Date and other non-plain object values.
 * buildUpdateData({
 *   updated_at: new Date(),
 * });
 *
 * // Returns:
 * {
 *   $set: {
 *     updated_at: Date,
 *   },
 * }
 */
export const buildUpdateData = (
  rawInput: Record<string, unknown>,
): IMongoUpdate => {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, true> = {};

  const walk = (obj: Record<string, unknown>, prefix = ''): void => {
    for (const [key, value] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${key}` : key;

      if (value === undefined) {
        continue;
      }

      if (value === null) {
        $unset[path] = true;
      } else if (isPlainObject(value)) {
        walk(value, path);
      } else {
        $set[path] = value;
      }
    }
  };

  walk(rawInput);

  const update: IMongoUpdate = {};

  if (Object.keys($set).length > 0) {
    update.$set = $set;
  }

  if (Object.keys($unset).length > 0) {
    update.$unset = $unset;
  }

  return update;
};

const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

/**
 * Walks a dot-notation path and applies `transform` to the leaf value.
 * Arrays are traversed automatically. Missing keys are not created.
 */
const mapPath = (
  value: unknown,
  segments: string[],
  transform: (leaf: unknown) => unknown,
): unknown => {
  // Arrays are traversed automatically, so no wildcard is needed in the path.
  if (Array.isArray(value)) {
    return value.map(item => mapPath(item, segments, transform));
  }

  // End of the path: transform the leaf value.
  if (segments.length === 0) return transform(value);

  if (!isPlainObject(value)) return value;

  const [key, ...rest] = segments;
  if (!(key in value)) return value; // missing key: don't create it

  return { ...value, [key]: mapPath(value[key], rest, transform) };
};

const mapPaths = (
  document: object,
  paths: readonly string[],
  transform: (leaf: unknown) => unknown,
): Record<string, unknown> => {
  let result: unknown = document;

  for (const path of paths) {
    result = mapPath(result, path.split('.'), transform);
  }

  return result as Record<string, unknown>;
};

/** Converts a 24-character hex string to `ObjectId`, leaves everything else as is. */
const stringToObjectId = (value: unknown): unknown =>
  typeof value === 'string' && OBJECT_ID_PATTERN.test(value)
    ? new ObjectId(value)
    : value;

/**
 * Checks whether a value is a BSON `ObjectId`, without using `instanceof`.
 *
 * `instanceof` fails when the value was created by a different copy of the
 * `bson` package than the one imported here (for example the CJS build used
 * by the `mongodb` driver versus the ESM build, or a duplicated install).
 * Every BSON value carries a `_bsontype` marker, so checking it works across
 * copies. Older `bson` versions use `'ObjectID'` and newer ones use
 * `'ObjectId'`, so both spellings are accepted.
 *
 * @param value - Value to check.
 * @returns `true` if the value looks like an `ObjectId` and exposes `toHexString()`.
 *
 * @example
 * ```ts
 * isObjectId(new ObjectId());   // true
 * isObjectId('665f1c2e8a1b2c3d4e5f6a7b'); // false
 * isObjectId(null);             // false
 * isObjectId({ _id: 1 });       // false
 * ```
 */
const isObjectId = (value: unknown): value is { toHexString(): string } =>
  typeof value === 'object' &&
  value !== null &&
  ['ObjectId', 'ObjectID'].includes((value as { _bsontype?: string })._bsontype ?? '');

/**
 * Converts an `ObjectId` to its 24-character hex string.
 *
 * Any value that is not an `ObjectId` (strings, numbers, `null`, `undefined`,
 * dates, plain objects, and so on) is returned as is, so it is safe to apply
 * to every leaf value of a document.
 *
 * @param value - Value to convert.
 * @returns The hex string if `value` is an `ObjectId`, otherwise `value` unchanged.
 *
 * @example
 * ```ts
 * objectIdToString(new ObjectId('665f1c2e8a1b2c3d4e5f6a7b'));
 * // '665f1c2e8a1b2c3d4e5f6a7b'
 *
 * objectIdToString('665f1c2e8a1b2c3d4e5f6a7b'); // unchanged (already a string)
 * objectIdToString(undefined);                  // undefined
 * ```
 */
const objectIdToString = (value: unknown): unknown =>
  isObjectId(value) ? value.toHexString() : value;

/**
 * Converts the listed fields of a document from string IDs to `ObjectId`.
 *
 * Only the given dot-notation paths are converted. Everything else is left
 * untouched. The input is not mutated, and a new object is returned.
 *
 * - Missing, `undefined` and `null` fields are skipped.
 * - Values that are already `ObjectId`, or are not 24-character hex strings,
 *   are left as they are, so invalid IDs fail loudly at schema validation.
 * - Arrays are traversed automatically, both arrays of IDs and arrays of objects.
 *
 * @param document - Document to convert.
 * @param paths - Dot-notation paths of the fields that hold IDs.
 * @returns A copy of the document with the listed fields converted.
 *
 * @example Plain field
 * ```ts
 * toObjectIds({ name: 'Admin', created_by_id: '665f1c2e8a1b2c3d4e5f6a7b' }, ['created_by_id']);
 * // { name: 'Admin', created_by_id: ObjectId('665f1c2e8a1b2c3d4e5f6a7b') }
 * ```
 *
 * @example Nested object
 * ```ts
 * toObjectIds({ owner: { user_id: '665f1c2e8a1b2c3d4e5f6a7b', name: 'Ann' } }, ['owner.user_id']);
 * // { owner: { user_id: ObjectId('665f1c2e8a1b2c3d4e5f6a7b'), name: 'Ann' } }
 * ```
 *
 * @example Array of IDs
 * ```ts
 * toObjectIds({ permission_ids: ['665f1c2e8a1b2c3d4e5f6a7b', '665f1c2e8a1b2c3d4e5f6a7c'] }, ['permission_ids']);
 * // { permission_ids: [ObjectId('...7b'), ObjectId('...7c')] }
 * ```
 *
 * @example Nested array of objects
 * ```ts
 * toObjectIds(
 *   {
 *     approvers: [
 *       { user_id: '665f1c2e8a1b2c3d4e5f6a7b', level: 1 },
 *       { user_id: '665f1c2e8a1b2c3d4e5f6a7c', level: 2 },
 *     ],
 *   },
 *   ['approvers.user_id'],
 * );
 * // { approvers: [{ user_id: ObjectId('...7b'), level: 1 }, { user_id: ObjectId('...7c'), level: 2 }] }
 * ```
 *
 * @example Several paths at once
 * ```ts
 * toObjectIds(data, ['created_by_id', 'owner.user_id', 'permission_ids', 'approvers.user_id']);
 * ```
 */
export const toObjectIds = (
  document: object,
  paths: readonly string[],
): Record<string, unknown> => mapPaths(document, paths, stringToObjectId);

/**
 * Converts the listed fields of a document from `ObjectId` to hex strings.
 *
 * Use this on read, so use cases only see plain strings. It follows the same
 * rules as `toObjectIds`: only the given dot-notation paths are converted,
 * arrays are traversed automatically, missing, `undefined` and `null` fields
 * are skipped, and the input is not mutated. Values that are not `ObjectId`
 * instances are left as they are.
 *
 * @typeParam T - Shape of the returned document.
 * @param document - Document to convert.
 * @param paths - Dot-notation paths of the fields that hold IDs.
 * @returns A copy of the document with the listed fields converted.
 *
 * @example Plain field and `_id`
 * ```ts
 * fromObjectIds<IRole>(doc, ['_id', 'created_by_id']);
 * // { _id: '665f1c2e8a1b2c3d4e5f6a7b', created_by_id: '665f1c2e8a1b2c3d4e5f6a7c', ... }
 * ```
 *
 * @example Nested object
 * ```ts
 * fromObjectIds(doc, ['owner.user_id']);
 * // { owner: { user_id: '665f1c2e8a1b2c3d4e5f6a7b', name: 'Ann' } }
 * ```
 *
 * @example Array of IDs
 * ```ts
 * fromObjectIds(doc, ['permission_ids']);
 * // { permission_ids: ['665f1c2e8a1b2c3d4e5f6a7b', '665f1c2e8a1b2c3d4e5f6a7c'] }
 * ```
 *
 * @example Nested array of objects
 * ```ts
 * fromObjectIds(doc, ['approvers.user_id']);
 * // { approvers: [{ user_id: '665f1c2e8a1b2c3d4e5f6a7b', level: 1 }, ...] }
 * ```
 */
export const fromObjectIds = <T = Record<string, unknown>>(
  document: object,
  paths: readonly string[],
): T => mapPaths(document, paths, objectIdToString) as T;

/**
 * Whitelists requested fields. Falls back to all allowed fields when none
 * are given or none are valid, so clients can't project arbitrary fields
 * (e.g. `password`).
 *
 * @param requested - Fields from the query, as an array or comma-separated string.
 * @param allowed - Whitelist of selectable fields.
 * @returns Valid requested fields, or all allowed fields as the fallback.
 */
export const resolveFields = <T extends string>(
  requested: string[] | string | undefined,
  allowed: readonly T[],
): T[] => {
  const list = typeof requested === 'string' ? requested.split(',') : (requested ?? []);
  const valid = list
    .map(f => f.trim())
    .filter((f): f is T => (allowed as readonly string[]).includes(f));

  return valid.length > 0 ? [...new Set(valid)] : [...allowed];
};


/**
 * Retrieves a value from an object using dot notation.
 *
 * Supports nested objects and keys containing dots. When resolving a path,
 * the longest matching key is preferred.
 *
 * @param query - The object to retrieve the value from.
 * @param path - The dot-separated property path.
 * @returns The value at the specified path, or `undefined` if the path does not exist.
 */
export function getQueryValue(
  query: Record<string, unknown>,
  path: string,
): unknown {
  if (!path) {
    return undefined;
  }

  const keys = path.split('.');
  let current: unknown = query;

  for (let i = 0; i < keys.length;) {
    if (typeof current !== 'object' || current === null) {
      return undefined;
    }

    const object = current as Record<string, unknown>;
    let found = false;

    for (let j = keys.length; j > i; j--) {
      const key = keys.slice(i, j).join('.');

      if (Object.prototype.hasOwnProperty.call(object, key)) {
        current = object[key];
        i = j;
        found = true;
        break;
      }
    }

    if (!found) {
      return undefined;
    }
  }

  return current;
}

export function getQueryString(query: Record<string, unknown>, path: string): string | undefined {
  const value = getQueryValue(query, path);
  return typeof value === 'string' ? value : undefined;
}

/**
 * Collection of utility functions.
 */
export default {
  parsePage,
  parsePageSize,
  calculateSkip,
  parseProjection,
  parseSort,
  parseFieldList,
  createProjection,
  createSort,
  excludeFields,
  addRegexFilter,
  addExactFilter,
  addObjectIdFilter,
  parseBoolean,
  addBooleanFilter,
  addDateRangeFilter,
  addNumberFilter,
  parseComparisons,
  buildUpdateData,
  toObjectIds,
  fromObjectIds,
  resolveFields,
  getQueryValue,
  getQueryString,
};
