import { actionBound, observable } from '@xmob/core';
import type {
  Label,
  LabelFields,
} from '@/shared/api/gitlab/endpoints/projects/labels/contracts';
import {
  validColor,
  validName,
} from '@/shared/api/gitlab/endpoints/projects/labels/normalize';
export const palette = [
  '#d43143',
  '#ed6a23',
  '#f5d350',
  '#249861',
  '#19a8ad',
  '#326bd8',
  '#7554bc',
  '#c53b82',
  '#60768d',
];
export class LabelDraft {
  @observable accessor name: string;
  @observable accessor description: string;
  @observable accessor color: string;
  @observable accessor archived: boolean;
  @observable accessor priority: string;
  constructor(readonly initial?: Label) {
    this.name = initial?.name ?? '';
    this.description = initial?.description ?? '';
    this.color = initial?.color ?? palette[5];
    this.archived = initial?.archived ?? false;
    this.priority = initial?.priority?.toString() ?? '';
  }
  @actionBound change(
    field: 'name' | 'description' | 'color' | 'priority',
    value: string,
  ) {
    this[field] = value;
  }
  @actionBound archive(value: boolean) {
    this.archived = value;
  }
  get dirty() {
    const item = this.initial;
    return (
      this.name !== (item?.name ?? '') ||
      this.description !== (item?.description ?? '') ||
      this.color.toLowerCase() !== (item?.color ?? palette[5]) ||
      this.archived !== (item?.archived ?? false) ||
      this.priority !== (item?.priority?.toString() ?? '')
    );
  }
  get priorityValid() {
    return (
      this.archived ||
      !this.priority ||
      (/^(?:0|[1-9][0-9]*)$/.test(this.priority) &&
        Number.isSafeInteger(Number(this.priority)))
    );
  }
  get ready() {
    return (
      this.dirty &&
      validName(this.name) &&
      validColor(this.color) &&
      this.priorityValid
    );
  }
  get fields(): LabelFields {
    return {
      name: this.name,
      description: this.description,
      color: this.color.toLowerCase(),
      archived: this.archived,
      priority: this.archived || !this.priority ? null : Number(this.priority),
    };
  }
}
// Pick the higher WCAG contrast ratio for a user-selected sRGB background.
export function preview(color: string) {
  if (!validColor(color)) return {};
  const value = (offset: number) => {
    const fraction = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return fraction <= 0.04045
      ? fraction / 12.92
      : ((fraction + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * value(1) + 0.7152 * value(3) + 0.0722 * value(5);
  return {
    'background-color': color,
    color: luminance > 0.179 ? '#000' : '#fff',
  };
}
