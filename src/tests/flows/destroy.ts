tests.register("Destroy", 5, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);

    const [client0, client1, client2] = workspaceMock.createClientsWithWidths(600, 600, 600);
    world.do((clientManager, desktopManager) => {
        Assert.assert(clientManager.hasClient(client0));
        Assert.assert(clientManager.hasClient(client1));
        Assert.assert(clientManager.hasClient(client2));
    });
    workspaceMock.activeWindow = client1;
    Assert.notFullyVisible(client0.getActualFrameGeometry());
    Assert.fullyVisible(client1.getActualFrameGeometry());
    Assert.notFullyVisible(client2.getActualFrameGeometry());

    // client0 is expected to move onto the screen (left edge)
    const expectedFrame0 = client1.getActualFrameGeometry().clone();
    expectedFrame0.x = 0;

    // client1 is expected to stay put
    const expectedFrame1 = client1.getActualFrameGeometry().clone();

    // client2 is expected to move onto the screen (right edge)
    const expectedFrame2 = client2.getActualFrameGeometry().clone();
    expectedFrame2.x = screen.width - expectedFrame2.width;

    world.destroy();
    world.destroy();
    Assert.equalRects(client0.getActualFrameGeometry(), expectedFrame0);
    Assert.equalRects(client1.getActualFrameGeometry(), expectedFrame1);
    Assert.equalRects(client2.getActualFrameGeometry(), expectedFrame2);
});

tests.register("Destroy cancels resize work", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);

    const resizeTimers = qtMock.getTimers(1000);
    Assert.equal(resizeTimers.length, 1);
    const resizeTimer = resizeTimers[0];

    let layoutChangedCalls = 0;
    world.do((clientManager, desktopManager) => {
        const desktop = desktopManager.getCurrentDesktop();
        Assert.assert(desktop !== undefined);
        if (desktop === undefined) {
            return;
        }

        const originalOnLayoutChanged = desktop.onLayoutChanged.bind(desktop);
        desktop.onLayoutChanged = () => {
            layoutChangedCalls++;
            originalOnLayoutChanged();
        };
    });

    world.onScreenResized();
    const layoutChangedCallsBeforeDestroy = layoutChangedCalls;
    const restartsBeforeDestroy = resizeTimer.restartCount;

    world.destroy();
    Assert.assert(resizeTimer.destroyed);

    // Workspace signals are disconnected as part of world teardown.
    workspaceMock.virtualScreenSizeChanged.fire();
    Assert.equal(resizeTimer.restartCount, restartsBeforeDestroy);

    // Synthetic late delivery only: MockQmlTimer does not model real QML timing.
    qtMock.fireTimerCallbacksAfterDestroy(1000);
    Assert.equal(layoutChangedCalls, layoutChangedCallsBeforeDestroy);
});

tests.register("Destroy client wrapper twice", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);

    const [client] = workspaceMock.createClients(100);
    const wrapperHolder: { value: ClientWrapper | null } = { value: null };
    world.doIfTiled(client, (clientManager, desktopManager, window) => {
        wrapperHolder.value = window.client;
    });
    Assert.assert(wrapperHolder.value !== null);
    if (wrapperHolder.value === null) {
        return;
    }
    const wrapper: ClientWrapper = wrapperHolder.value;

    workspaceMock.removeWindow(client);
    Assert.assert(!getClientManager(world).hasClient(client));
    wrapper.destroy(FocusPassing.Type.None);

    world.destroy();
});

tests.register("Destroy repeated transient cleanup preserves sibling", 1, () => {
    const config = getDefaultConfig();
    config.windowRules = '[{ "class": ".*", "tile": true }]';
    const { workspaceMock, world } = init(config);

    const parent = new MockKwinClient(new MockQmlRect(10, 20, 300, 200));
    const child0 = new MockKwinClient(new MockQmlRect(20, 30, 50, 50), parent);
    const child1 = new MockKwinClient(new MockQmlRect(30, 40, 60, 60), parent);
    workspaceMock.createWindows(parent, child0, child1);

    const wrapperHolders: {
        parent: ClientWrapper | null;
        child0: ClientWrapper | null;
        child1: ClientWrapper | null;
    } = {
        parent: null,
        child0: null,
        child1: null,
    };
    world.doIfTiled(parent, (clientManager, desktopManager, window) => {
        wrapperHolders.parent = window.client;
    });
    world.doIfTiled(child0, (clientManager, desktopManager, window) => {
        wrapperHolders.child0 = window.client;
        clientManager.floatClient(window.client);
    });
    world.doIfTiled(child1, (clientManager, desktopManager, window) => {
        wrapperHolders.child1 = window.client;
        clientManager.floatClient(window.client);
    });
    Assert.assert(wrapperHolders.parent !== null);
    Assert.assert(wrapperHolders.child0 !== null);
    Assert.assert(wrapperHolders.child1 !== null);
    if (wrapperHolders.parent === null || wrapperHolders.child0 === null || wrapperHolders.child1 === null) {
        return;
    }
    const parentWrapper: ClientWrapper = wrapperHolders.parent;
    const child0Wrapper: ClientWrapper = wrapperHolders.child0;
    const child1Wrapper: ClientWrapper = wrapperHolders.child1;

    let child0GeometryChanges = 0;
    let child1GeometryChanges = 0;
    child0.frameGeometryChanged.connect(() => child0GeometryChanges++);
    child1.frameGeometryChanged.connect(() => child1GeometryChanges++);

    child0Wrapper.destroy(FocusPassing.Type.None);
    child0Wrapper.destroy(FocusPassing.Type.None);
    parentWrapper.moveTransients(10, 0);

    Assert.equal(child0GeometryChanges, 0);
    Assert.equal(child1GeometryChanges, 1);

    // Clean up the parent before its remaining child to cover out-of-order teardown.
    parentWrapper.destroy(FocusPassing.Type.None);
    child1Wrapper.destroy(FocusPassing.Type.None);
    child1Wrapper.destroy(FocusPassing.Type.None);
    world.destroy();
});

tests.register("Destroy removes client before teardown re-entry", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock, world } = init(config);

    const [survivor, client] = workspaceMock.createClientsWithWidths(100, 100);
    let liveDuringDestruction: boolean | undefined;
    workspaceMock.windowActivated.connect((activeWindow) => {
        if (activeWindow !== survivor || liveDuringDestruction !== undefined) {
            return;
        }

        world.do((clientManager, desktopManager) => {
            liveDuringDestruction = clientManager.hasClient(client);
        });
    });

    workspaceMock.removeWindow(client);
    Assert.assert(liveDuringDestruction !== undefined);
    Assert.equal(liveDuringDestruction, false);
    world.destroy();
});
