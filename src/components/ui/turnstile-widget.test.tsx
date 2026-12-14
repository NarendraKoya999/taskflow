// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type WidgetOptions = {
  action: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => boolean;
  "timeout-callback": () => void;
};
let widgetSequence = 0;
const renderWidget = vi.fn<(container: HTMLElement, options: WidgetOptions) => string>(() => "widget-" + ++widgetSequence);
const removeWidget = vi.fn();
const api = { render: renderWidget, remove: removeWidget };
const loaded = () => (window as Window & { taskflowTurnstileLoaded?: () => void }).taskflowTurnstileLoaded;
async function completeLoad() {
  await waitFor(() => expect(loaded()).toBeTypeOf("function"));
  act(() => loaded()?.());
}
let Widget: typeof import("./turnstile-widget").TurnstileWidget;

beforeEach(async () => {
  vi.resetModules();
  // Preserve the React instance used by Testing Library across module resets.
  vi.doMock("react", async () => react);
  widgetSequence = 0;
  renderWidget.mockClear();
  removeWidget.mockClear();
  Object.defineProperty(window, "turnstile", { configurable: true, writable: true, value: api });
  Widget = (await import("./turnstile-widget")).TurnstileWidget;
});
import * as react from "react";

afterEach(() => {
  cleanup();
  vi.doUnmock("react");
  Reflect.deleteProperty(window, "turnstile");
  document.querySelectorAll('script[src*="challenges.cloudflare.com/turnstile"]').forEach(node => node.remove());
});

const key = "fictional-site-key";
const options = (index = 0) => renderWidget.mock.calls[index][1];

describe("TurnstileWidget", () => {
  it("renders two independent widgets with separate actions and tokens", async () => {
    const waitlist = vi.fn();
    const contact = vi.fn();
    render(<><Widget siteKey={key} action="waitlist" onTokenChange={waitlist} /><Widget siteKey={key} action="contact" onTokenChange={contact} /></>);
    await completeLoad();
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(2));
    expect(options(0).action).toBe("waitlist");
    expect(options(1).action).toBe("contact");
    act(() => options(0).callback("waitlist-token"));
    expect(waitlist).toHaveBeenLastCalledWith("waitlist-token");
    expect(contact).toHaveBeenLastCalledWith(null);
    act(() => options(1).callback("contact-token"));
    expect(contact).toHaveBeenLastCalledWith("contact-token");
  });
  it("invalidates expired tokens and ignores stale callbacks", async () => {
    const notify = vi.fn();
    render(<Widget siteKey={key} action="waitlist" onTokenChange={notify} />);
    await completeLoad();
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(1));
    act(() => options().callback("token"));
    act(() => options()["expired-callback"]());
    expect(notify).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("status").textContent).toContain("expired");
    act(() => options().callback("stale-token"));
    expect(notify).toHaveBeenLastCalledWith(null);
  });
  it("recreates the widget after error and manual retry", async () => {
    const notify = vi.fn();
    render(<Widget siteKey={key} action="contact" onTokenChange={notify} />);
    await completeLoad();
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(1));
    act(() => { options()["error-callback"](); });
    fireEvent.click(screen.getByRole("button", { name: "Retry security check" }));
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(2));
    expect(removeWidget).toHaveBeenCalledWith("widget-1");
    expect(notify).toHaveBeenLastCalledWith(null);
  });
  it("clears tokens and removes widgets on reset and unmount", async () => {
    const notify = vi.fn();
    const view = render(<Widget siteKey={key} action="contact" onTokenChange={notify} />);
    await completeLoad();
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(1));
    act(() => options().callback("token"));
    view.rerender(<Widget siteKey={key} action="contact" onTokenChange={notify} resetVersion={1} />);
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(2));
    expect(notify).toHaveBeenLastCalledWith(null);
    expect(removeWidget).toHaveBeenCalledWith("widget-1");
    view.unmount();
    expect(removeWidget).toHaveBeenCalledWith("widget-2");
    act(() => options(1).callback("stale"));
    expect(notify).toHaveBeenLastCalledWith(null);
  });
  it("fails closed when the site key is absent", async () => {
    const notify = vi.fn();
    render(<Widget siteKey="" action="waitlist" onTokenChange={notify} />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("unavailable"));
    expect(renderWidget).not.toHaveBeenCalled();
    expect(notify).toHaveBeenLastCalledWith(null);
  });
  it("loads a single script for simultaneous mounts", async () => {
    Reflect.deleteProperty(window, "turnstile");
    render(<><Widget siteKey={key} action="waitlist" onTokenChange={vi.fn()} /><Widget siteKey={key} action="contact" onTokenChange={vi.fn()} /></>);
    await waitFor(() => expect(document.querySelectorAll('script[src*="challenges.cloudflare.com/turnstile"]')).toHaveLength(1));
    Object.defineProperty(window, "turnstile", { configurable: true, writable: true, value: api });
    expect(renderWidget).not.toHaveBeenCalled();
    await completeLoad();
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(2));
  });
});
