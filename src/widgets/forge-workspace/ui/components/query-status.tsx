import { t } from '@/shared/lib/i18n';
export const ForgeQueryStatus = (_props: {
  query: {
    isLoading: boolean;
    isFetching: boolean;
    error: Error | null;
  };
}) => {
  return (
    <>
      {(() => {
        if (_props.query.isLoading)
          return <p role="status">{t('forge.loading')}</p>;
        if (_props.query.error)
          return <p role="alert">{_props.query.error.message}</p>;
        return null;
      })()}
    </>
  );
};
