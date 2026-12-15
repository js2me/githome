import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import {
  type CiSource,
  sources,
} from '@/entities/notifications/model/subscription';
import { t } from '@/shared/lib/i18n';
import type { RepositoryNotificationsVM } from '../../model/vm';

const input = 'glass-input h-10 min-w-0 w-full rounded-lg px-3 font-normal';
export const CiEditor = observer(
  ({ model }: { model: RepositoryNotificationsVM }) => {
    const id = useId();
    const editor = model.editor;
    if (!editor) return null;
    return (
      <form
        ref={editor.form}
        className="grid min-w-0 gap-4 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          model.save();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') model.cancel();
        }}
      >
        <h4 className="font-semibold">
          {t(
            editor.isJob
              ? 'notifications.jobRule'
              : 'notifications.pipelineRule',
          )}
        </h4>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="grid min-w-0 gap-1 font-medium">
            {t('notifications.runs')}
            <select
              className={input}
              value={editor.source}
              onChange={(e) =>
                editor.setSource(e.currentTarget.value as CiSource)
              }
            >
              {sources.map((source) => (
                <option key={source} value={source}>
                  {t(`notifications.source.${source}`)}
                </option>
              ))}
            </select>
          </label>
          {editor.needsRef && (
            <label className="grid min-w-0 gap-1 font-medium">
              {t(editor.source === 'branch' ? 'files.branch' : 'pipelines.tag')}
              <input
                className={input}
                required
                list={`${id}-refs`}
                value={editor.ref}
                autoComplete="off"
                onFocus={() => editor.setField('ref')}
                onBlur={() => editor.setField(null)}
                onChange={(e) => editor.setRef(e.currentTarget.value)}
              />
            </label>
          )}
          {editor.isJob && (
            <label className="grid min-w-0 gap-1 font-medium">
              {t('notifications.jobName')}
              <input
                className={input}
                required
                list={`${id}-jobs`}
                value={editor.job}
                autoComplete="off"
                placeholder="deploy-prod"
                onFocus={() => editor.setField('job')}
                onBlur={() => editor.setField(null)}
                onChange={(e) => editor.setJob(e.currentTarget.value)}
              />
            </label>
          )}
          <datalist id={`${id}-refs`}>
            {editor.field === 'ref' &&
              editor.suggestions.map((value) => (
                <option key={value} value={value} />
              ))}
          </datalist>
          <datalist id={`${id}-jobs`}>
            {editor.field === 'job' &&
              editor.suggestions.map((value) => (
                <option key={value} value={value} />
              ))}
          </datalist>
        </div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-1">
          <legend className="sr-only">{t('notifications.events')}</legend>
          {editor.options.map((event) => (
            <label
              key={event}
              className="flex min-h-9 cursor-pointer items-center gap-2"
            >
              <input
                className="size-4 shrink-0 accent-brand"
                type="checkbox"
                checked={editor.events.includes(event)}
                onChange={() => editor.toggle(event)}
              />
              {t(`notifications.ci.${event}`)}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="glass-control min-h-9 rounded-lg px-4"
            onClick={model.cancel}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="glass-primary min-h-9 rounded-lg px-4 font-semibold disabled:opacity-50"
            disabled={!editor.valid}
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    );
  },
);
