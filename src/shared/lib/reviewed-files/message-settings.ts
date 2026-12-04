import { appStorage } from '@/shared/lib/storage';
import { REVIEWED_FILES_EMOJI } from './note';

export const reviewMessageEmojiKey = appStorage.key(
  'review-message-emoji',
  REVIEWED_FILES_EMOJI,
);
export const reviewMessageTextKey = appStorage.key('review-message-text', '');

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export const isReviewMessageEmoji = (value: string) =>
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(value) &&
  Array.from(segmenter.segment(value)).length === 1;

export const formatReviewMessage = (emoji: string, extraText: string) => {
  const text = extraText
    .trim()
    // Keep the optional text literal in GitLab Markdown.
    .replace(/[!-/:-@[-`{-~]/g, '\\$&');
  return [isReviewMessageEmoji(emoji) ? emoji : REVIEWED_FILES_EMOJI, text]
    .filter(Boolean)
    .join(' ');
};

export const getReviewMessage = () =>
  formatReviewMessage(reviewMessageEmojiKey.value, reviewMessageTextKey.value);
