tests.register("ClientWrapper geometry placement tracking", 1, () => {
    init(getDefaultConfig());
    const kwinClient = new MockKwinClient(new MockQmlRect(0, 0, 400, 300));
    let frameGeometryAssignments = 0;
    const originalDescriptor = Object.getOwnPropertyDescriptor(MockKwinClient.prototype, "frameGeometry")!;
    Object.defineProperty(kwinClient, "frameGeometry", {
        get() {
            return originalDescriptor.get!.call(this);
        },
        set(rect: MockQmlRect) {
            frameGeometryAssignments++;
            originalDescriptor.set!.call(this, rect);
        },
        configurable: true,
    });

    const wrapper = new ClientWrapper(
        kwinClient as unknown as KwinClient,
        () => ({ destroy: () => {} }),
        null,
        null,
        () => {},
    );

    wrapper.place(100, 20, 500, 600);
    Assert.equal(frameGeometryAssignments, 1, { message: "Successful place() should only assign frameGeometry once" });
    Assert.assert(
        wrapper.isManipulatingGeometry(new MockQmlRect(100, 20, 500, 600)),
        { message: "isManipulatingGeometry should match distinct QmlRect instances with equal rounded values" },
    );
    Assert.assert(
        wrapper.isManipulatingGeometry(new MockQmlRect(100.2, 19.8, 500.1, 599.9)),
        { message: "isManipulatingGeometry should ignore sub-pixel jitter" },
    );
    Assert.assert(
        !wrapper.isManipulatingGeometry(new MockQmlRect(120, 20, 500, 600)),
        { message: "isManipulatingGeometry should reject different geometries" },
    );

    wrapper.setMaximize(true, true);
    Assert.assert(
        !wrapper.isManipulatingGeometry(new MockQmlRect(100, 20, 500, 600)),
        { message: "setMaximize(true, true) should clear stale lastPlacement" },
    );
});
