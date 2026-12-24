import merge from 'deepmerge';
import update, { Spec } from 'immutability-helper';
import { isPlainObject } from '../../helpers/plainObject';

import { Nestable, Path } from '../types';
import { SiblingDirection, getSiblingDirection } from './path';

export function getEntityFromPath<T extends Nestable = Nestable>(
  root: Nestable,
  path: Path
): T {
  const step = path.length ? path[0] : null;

  if (step !== null && root.children && root.children[step]) {
    return getEntityFromPath<T>(root.children[step] as Nestable, path.slice(1));
  }

  return root as T;
}

export function buildUpdateMutation(path: Path, mutation: Spec<Nestable>) {
  let pathedMutation: Spec<Nestable> = mutation;

  for (let i = path.length - 1; i >= 0; i--) {
    pathedMutation = {
      children: {
        [path[i]]: pathedMutation,
      },
    } as Spec<Nestable>;
  }

  return pathedMutation;
}

export function buildUpdateParentMutation(path: Path, mutation: Spec<Nestable>) {
  let pathedMutation: Spec<Nestable> = mutation;

  for (let i = path.length - 2; i >= 0; i--) {
    pathedMutation = {
      children: {
        [path[i]]: pathedMutation,
      },
    } as Spec<Nestable>;
  }

  return pathedMutation;
}

export function buildRemoveMutation(path: Path, replacement?: Nestable) {
  const val: [number, number] | [number, number, Nestable] = replacement ? [path.last(), 1, replacement] : [path.last(), 1];
  return buildUpdateParentMutation(path, {
    children: {
      $splice: [val],
    },
  });
}

export function buildInsertMutation(
  destination: Path,
  entities: Nestable[],
  destinationModifier: number = 0
) {
  return buildUpdateParentMutation(destination, {
    children: {
      $splice: [[destination.last() + destinationModifier, 0, ...entities]],
    },
  });
}

export function buildAppendMutation(destination: Path, entities: Nestable[]) {
  return buildUpdateParentMutation(destination, {
    children: {
      $push: entities,
    },
  });
}

export function buildPrependMutation(destination: Path, entities: Nestable[]) {
  return buildUpdateParentMutation(destination, {
    children: {
      $unshift: entities,
    },
  });
}

export function moveEntity<T extends Nestable>(
  root: T,
  source: Path,
  destination: Path,
  transform?: (entity: Nestable) => Nestable | Nestable[],
  replace?: (entity: Nestable) => Nestable
): T {
  const entity = transform
    ? transform(getEntityFromPath(root, source))
    : getEntityFromPath(root, source);
  const siblingDirection = getSiblingDirection(source, destination);

  const destinationModifier = siblingDirection === SiblingDirection.After ? -1 : 0;

  const replacement = replace?.(getEntityFromPath(root, source));
  const removeMutation = buildRemoveMutation(source, replacement);
  const insertMutation = buildInsertMutation(
    destination,
    Array.isArray(entity) ? entity : [entity],
    destinationModifier
  );

  const mutation = merge<Spec<Nestable>>(removeMutation, insertMutation, {
    isMergeableObject: (val) => {
      return isPlainObject(val) || Array.isArray(val);
    },
  });

  const newBoard = update(root as Nestable, mutation) as T;

  return newBoard;
}

export function removeEntity<T extends Nestable>(root: T, target: Path, replacement?: Nestable): T {
  return update(root as Nestable, buildRemoveMutation(target, replacement)) as T;
}

export function insertEntity<T extends Nestable>(
  root: T,
  destination: Path,
  entities: Nestable[]
): T {
  return update(root as Nestable, buildInsertMutation(destination, entities)) as T;
}

export function appendEntities<T extends Nestable>(
  root: T,
  destination: Path,
  entities: Nestable[]
): T {
  return update(root as Nestable, buildAppendMutation(destination, entities)) as T;
}

export function prependEntities<T extends Nestable>(
  root: T,
  destination: Path,
  entities: Nestable[]
): T {
  return update(root as Nestable, buildPrependMutation(destination, entities)) as T;
}

export function updateEntity<T extends Nestable>(
  root: T,
  path: Path,
  mutation: Spec<Nestable>
): T {
  return update(root as Nestable, buildUpdateMutation(path, mutation)) as T;
}

export function updateParentEntity<T extends Nestable>(
  root: T,
  path: Path,
  mutation: Spec<Nestable>
): T {
  return update(root as Nestable, buildUpdateParentMutation(path, mutation)) as T;
}
