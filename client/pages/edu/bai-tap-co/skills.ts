import { useMemo } from 'react';

import { useRequest } from '../kit.js';
import type { Skill } from './types.js';

interface Tree {
  readonly chuDe: readonly { id: number; levelKey: string }[];
  readonly kyNang: readonly {
    id: number;
    chuDeId: number;
    ma: string;
    ten: string;
    trangThai: string;
  }[];
}

/**
 * The active skills of the curriculum, for tagging an exercise or a set. Read once from `/chuongTrinh/cay`; without the
 * curriculum (no `edu.chuongTrinh` view) the list is empty and the page hides the skill fields.
 */
export function useSkills(): {
  readonly skills: readonly Skill[];
  readonly available: boolean;
} {
  const { result } = useRequest<Tree>('/chuongTrinh/cay', {});
  return useMemo(() => {
    if (result.state !== 'ready') return { skills: [], available: false };
    const levels = new Map(
      result.data.chuDe.map((topic) => [topic.id, topic.levelKey]),
    );
    return {
      available: true,
      skills: result.data.kyNang
        .filter((skill) => skill.trangThai === 'hoat_dong')
        .map((skill) => ({
          id: skill.id,
          ma: skill.ma,
          ten: skill.ten,
          levelKey: levels.get(skill.chuDeId) ?? '',
        })),
    };
  }, [result]);
}

export const skillLabel = (skill: Skill): string =>
  `${skill.ma} · ${skill.ten}`;
