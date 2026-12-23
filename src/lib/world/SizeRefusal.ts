// Some clients can't take the exact size we ask for (e.g. due to rounding with fractional scaling).
// On Wayland, asking such a client for a size it doesn't have makes Kwin wait for the client's next commit, and then
// confine the window to the screen. If we kept asking, an off-screen window would keep getting pulled to the screen edge.
class SizeRefusal {
    // a single mismatch may just be a commit that was made before the client got our request
    private static readonly minRefusals = 2;

    private requested: QmlRect | null = null;
    private actual: QmlRect | null = null;
    private nRefusals = 0;

    public onRequested(requested: QmlRect) {
        if (this.requested === null || !SizeRefusal.sizeEquals(this.requested, requested)) {
            this.requested = requested;
            this.nRefusals = 0;
        }
    }

    public onAccepted() {
        this.nRefusals = 0;
    }

    public onCommitted(actual: QmlRect) {
        if (this.requested === null || SizeRefusal.sizeEquals(this.requested, actual)) {
            this.nRefusals = 0;
            return;
        }
        if (this.actual === null || !SizeRefusal.sizeEquals(this.actual, actual)) {
            this.actual = actual;
            this.nRefusals = 0;
        }
        this.nRefusals++;
    }

    public isRefused(current: QmlRect) {
        return this.nRefusals >= SizeRefusal.minRefusals && SizeRefusal.sizeEquals(this.actual!, current);
    }

    public static sizeEquals(a: QmlRect, b: QmlRect) {
        return a.width.round() === b.width.round() && a.height.round() === b.height.round();
    }
}
