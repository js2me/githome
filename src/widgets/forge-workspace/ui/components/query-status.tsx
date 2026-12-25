import { t } from '@/shared/lib/i18n';
export const ForgeQueryStatus = (props: {
  query: {
    isLoading: boolean;
    isFetching: boolean;
    error: Error | null;
  };
}) => {
  return (
    <>
      {props.query.isLoading ? (
        <p role="status">{t('forge.loading')}</p>
      ) : props.query.error ? (
        <p role="alert">{props.query.error.message}</p>
      ) : null}
    </>
  );
};
