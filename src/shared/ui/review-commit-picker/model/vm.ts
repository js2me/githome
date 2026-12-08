import { actionBound, observable } from 'mobx';
import type { ReactNode, RefObject } from 'react';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';

interface ReviewCommitPickerPayload {
  pickerRef: RefObject<HTMLDetailsElement>;
  selected: { sha: string; label?: string } | null;
  query: {
    hasNextPage: boolean;
    isFetching: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: (options: { cancelRefetch: boolean }) => Promise<unknown>;
  };
  onOpen?: () => void;
  onReset: () => void;
  children: ReactNode;
}

export class ReviewCommitPickerVM extends VM<ReviewCommitPickerPayload> {
  readonly menu = createRef<HTMLDivElement>();
  @observable accessor open = false;

  @actionBound
  setOpen(open: boolean) {
    this.open = open;
    if (open) this.payload.onOpen?.();
  }

  @actionBound
  loadMore() {
    const { query } = this.payload;
    if (this.open && query.hasNextPage && !query.isFetching) {
      void query.fetchNextPage({ cancelRefetch: false });
    }
  }
}
