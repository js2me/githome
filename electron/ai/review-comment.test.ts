import { describe, expect, it, vi } from "vitest";
import { createReviewCommentReservation, ReviewCommentPublication } from "./review-comment";

describe("AI review comment publication", () => {
  it("waits for the matching renderer reply and starts at most one publication", async () => {
    const send = vi.fn((_id: string, _body: string) => true);
    const comment = new ReviewCommentPublication(send);
    const { signal } = new AbortController();
    const result = comment.publish("  Why is this exported?  ", signal);
    const [id, body] = send.mock.calls[0];
    expect(body).toBe("Why is this exported?");

    comment.finish("another-call", "published");
    expect(await comment.publish("Duplicate", signal)).toMatchObject({ success: false });
    expect(send).toHaveBeenCalledTimes(1);
    comment.finish(id, "failed");
    expect(await result).toMatchObject({ success: false });
  });

  it("reports publication only after renderer success", async () => {
    const comment = new ReviewCommentPublication((id) => {
      comment.finish(id, "published");
      return true;
    });
    expect(await comment.publish("Please add a test.", new AbortController().signal))
      .toMatchObject({ success: true });
  });

  it("shares same-body deduplication with the generic Forge tool even after an unconfirmed write", async () => {
    const reserve = createReviewCommentReservation();
    const send = vi.fn((_id: string, _body: string) => true);
    const comment = new ReviewCommentPublication(send, reserve);
    const signal = new AbortController().signal;

    expect(reserve("Please add coverage.\nSecond line.")).toBe(true);
    expect(await comment.publish("  Please add coverage.\r\nSecond line. ", signal))
      .toMatchObject({ success: false, message: expect.stringContaining("already been attempted") });
    expect(send).not.toHaveBeenCalled();

    const pending = comment.publish("A different request.", signal);
    comment.finish(send.mock.calls[0][0], "failed");
    expect(await pending).toMatchObject({ success: false });
    expect(reserve(" A different request. ")).toBe(false);
  });

  it.each(["failed to validate\r\n\t/merge", "/close", "\0test", "x".repeat(10_001)])(
    "never forwards an invalid tool body",
    async (body) => {
      const send = vi.fn(() => true);
      const comment = new ReviewCommentPublication(send);
      expect(await comment.publish(body, new AbortController().signal))
        .toMatchObject({ success: false });
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("drops pending responses on cancellation and never tries to post again", async () => {
    const send = vi.fn((_id: string, _body: string) => true);
    const comment = new ReviewCommentPublication(send);
    const controller = new AbortController();
    const result = comment.publish("Please add a test.", controller.signal);
    controller.abort();
    comment.finish(send.mock.calls[0][0], "published");
    expect(await result).toMatchObject({ success: false });
    expect(await comment.publish("Try again", new AbortController().signal)).toMatchObject({ success: false });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
