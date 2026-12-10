import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { SelectField } from '../form-parts.js';
import { skillLabel } from './skills.js';
import type { Skill } from './types.js';

/** A skill chooser: the skills in curriculum order, with "none" first. */
export function SkillField(props: {
  readonly id: string;
  readonly label: string;
  readonly skills: readonly Skill[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly emptyLabel?: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <SelectField
      id={props.id}
      label={props.label}
      value={props.value}
      onChange={props.onChange}
      options={[
        { value: '', label: props.emptyLabel ?? t('edu.baiTapCo.noSkill') },
        ...props.skills.map((skill) => ({
          value: String(skill.id),
          label: skillLabel(skill),
        })),
      ]}
    />
  );
}
