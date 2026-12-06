tests.register("Drag tiled window, untile", 20, () => {
    const config = getDefaultConfig();
    config.untileOnDrag = true;
    const { qtMock, workspaceMock, world } = init(config);
    const clientManager = getClientManager(world);

    const [client0, client1] = workspaceMock.createClients(2);
    Assert.tiledClient(clientManager, client0);
    Assert.tiledClient(clientManager, client1);
    Assert.grid(config, tilingArea, 100, [[client0], [client1]], true);

    workspaceMock.moveWindow(client0, new MockQmlPoint(10, 10));
    Assert.notTiledClient(clientManager, client0);
    Assert.tiledClient(clientManager, client1);
    Assert.grid(config, tilingArea, 100, [[client1]], true);
});

tests.register("Drag tiled window, keep tiled", 20, () => {
    const config = getDefaultConfig();
    config.untileOnDrag = false;
    const { qtMock, workspaceMock, world } = init(config);
    const clientManager = getClientManager(world);

    const [client0, client1] = workspaceMock.createClients(2);
    Assert.tiledClient(clientManager, client0);
    Assert.tiledClient(clientManager, client1);
    Assert.grid(config, tilingArea, 100, [[client0], [client1]], true);

    const move = new MockQmlPoint(10, 10);
    workspaceMock.moveWindow(client0, move, move, move, move, move, move, move, move, move); // many moves in order to trigger externalFrameGeometryChangedRateLimiter
    Assert.tiledClient(clientManager, client0);
    Assert.tiledClient(clientManager, client1);
    Assert.grid(config, tilingArea, 100, [[client0], [client1]], true);
});

tests.register("Drag tiled window holds layout until interactiveMoveResizeFinished", 1, () => {
    const config = getDefaultConfig();
    config.untileOnDrag = false;
    const { workspaceMock } = init(config);

    const [client] = workspaceMock.createClientsWithWidths(200);
    client.move = true;
    client.interactiveMoveResizeStarted.fire();

    const draggedFrame = new MockQmlRect(120, 40, 220, 500);
    client.frameGeometry = draggedFrame;
    Assert.equalRects(client.getActualFrameGeometry(), draggedFrame);

    // KWin clears `move` in leaveInteractiveMoveResize() before interactiveMoveResizeFinished().
    client.move = false;
    const preFinishFrame = new MockQmlRect(125, 45, 220, 500);
    client.frameGeometry = preFinishFrame;
    Assert.equalRects(client.getActualFrameGeometry(), preFinishFrame);

    client.interactiveMoveResizeFinished.fire();
    Assert.grid(config, tilingArea, 200, [[client]], true);
});
