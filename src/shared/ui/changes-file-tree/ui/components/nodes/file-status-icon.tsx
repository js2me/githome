import { Dynamic } from 'solid-js/web';
import type { ChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRightArrowLeft,
  CircleMinusFill,
  CirclePlusFill,
  Pencil,
} from '@/shared/lib/solid/icons';
import './file-status-icon.css';

const fileStatuses = {
  added: {
    Icon: CirclePlusFill,
    get label() {
      return t('review.added');
    },
  },
  deleted: {
    Icon: CircleMinusFill,
    get label() {
      return t('review.deleted');
    },
  },
  modified: {
    Icon: Pencil,
    get label() {
      return t('review.modified');
    },
  },
  renamed: {
    Icon: ArrowRightArrowLeft,
    get label() {
      return t('review.renamed');
    },
  },
} satisfies Record<
  ChangeFileStatus,
  {
    Icon: typeof Pencil;
    label: string;
  }
>;
export const FileStatusIcon = (_props: { status: ChangeFileStatus }) => {
  const getIcon = () => fileStatuses[_props.status].Icon;
  return (
    <span
      class={`changes-file-tree__status-icon changes-file-tree__status-icon--${_props.status}`}
      role="img"
      aria-label={fileStatuses[_props.status].label}
      title={fileStatuses[_props.status].label}
    >
      <Dynamic
        component={getIcon()}
        width={14}
        height={14}
        aria-hidden="true"
      />
    </span>
  );
};
