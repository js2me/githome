import { actionBound, observable } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { WorkspaceVM } from './workspace';

export class AccountSwitcherVM extends WorkspaceVM<{ showProfile?: boolean }> {
  readonly dialog = createRef<HTMLDialogElement>();
  @observable accessor isOpen = false;

  get settings() {
    return this.globals.stores.settings;
  }

  @actionBound
  open() {
    this.dialog.current?.showModal();
    this.isOpen = Boolean(this.dialog.current?.open);
  }

  @actionBound
  onClose() {
    this.isOpen = Boolean(this.dialog.current?.open);
  }

  @actionBound
  close() {
    this.dialog.current?.close();
  }

  @actionBound
  select(id: string) {
    this.close();
    if (id === this.settings.activeSession?.id) return;
    this.settings.setActiveConnection(id);
    this.globals.navigation.tabState.openHome(id, { accountSwitch: true });
  }
}
