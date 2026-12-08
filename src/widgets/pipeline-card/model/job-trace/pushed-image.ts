const pushLine =
  /^[\t ]*(?:pushing image|(?:#\d+[\t ]+\d+(?:\.\d+)?[\t ]+)?pushing manifest for)[\t ]+(?:docker:\/\/)?(\S+)(?:[\t ]+\d+(?:\.\d+)?s done)?[\t ]*$/gim;

const imageReference =
  /^(?:(?:[\w.-]+|\[[\da-fA-F:]+\])(?::\d+)?\/)?[\w.-]+(?:\/[\w.-]+)*(?::[\w][\w.-]{0,127})?(?:@[\w.+-]+:[\da-fA-F]{32,})?$/;

export const findPushedImage = (text: string) => {
  let image: string | undefined;
  for (const [, reference] of text.matchAll(pushLine)) {
    // A bare word could be a status message rather than an image reference.
    if (/[/@:]/.test(reference) && imageReference.test(reference)) {
      image = reference;
    }
  }
  return image;
};
