tests.register("External resize", 1, () => {
    const config = getDefaultConfig();
    const { qtMock, workspaceMock, world } = init(config);

    function getClientDesiredFrame(width: number) {
        return new MockQmlRect(10, 10, width, 200);
    }

    function getTiledFrame(width: number) {
        return new MockQmlRect(
            tilingArea.x + Math.round((tilingArea.width - width) / 2),
            tilingArea.y,
            width,
            tilingArea.height,
        );
    }

    const [client] = workspaceMock.createClientsWithFrames(getClientDesiredFrame(100));
    Assert.equalRects(client.getActualFrameGeometry(), getTiledFrame(100), { message: "We should tile the window, respecting its desired width" });

    function testExternalResizing() {
        client.frameGeometry = getClientDesiredFrame(110);
        Assert.equalRects(client.getActualFrameGeometry(), getTiledFrame(110), { message: "We should re-arrange the window, respecting its new desired width" });

        client.frameGeometry = getClientDesiredFrame(120);
        Assert.equalRects(client.getActualFrameGeometry(), getTiledFrame(120), { message: "We should re-arrange the window, respecting its new desired width" });

        client.frameGeometry = getClientDesiredFrame(130);
        Assert.equalRects(client.getActualFrameGeometry(), getTiledFrame(130), { message: "We should re-arrange the window, respecting its new desired width" });

        client.frameGeometry = getClientDesiredFrame(140);
        Assert.equalRects(client.getActualFrameGeometry(), getTiledFrame(140), { message: "We should re-arrange the window, respecting its new desired width" });

        client.frameGeometry = getClientDesiredFrame(200);
        Assert.equalRects(client.getActualFrameGeometry(), getClientDesiredFrame(200), { message: "We should give up and let the client have its desired frame" });
    }

    timeControl(addTime => {
        testExternalResizing();
        addTime(1000);
        // the concession has expired, let's test again
        testExternalResizing();
    });
});

tests.register("Delayed Wayland placement commits do not exhaust rate limiter", 1, () => {
    const config = getDefaultConfig();
    const { workspaceMock } = init(config);

    const [client0, client1] = workspaceMock.createClientsWithWidths(tilingArea.width, tilingArea.width);
    workspaceMock.activeWindow = client1;

    const placedOffScreen = client0.getFrameGeometryCopy();
    Assert.assert(rectRight(placedOffScreen) <= tilingArea.x, { message: "First column should be off-screen to the left" });

    timeControl(() => {
        // Simulate repeated delayed Wayland frameGeometryChanged events matching Karousel's own placement
        for (let i = 0; i < 6; i++) {
            const staleOldGeometry = new MockQmlRect(
                placedOffScreen.x + 20 + i,
                placedOffScreen.y,
                placedOffScreen.width,
                placedOffScreen.height,
            );
            client0.frameGeometryChanged.fire(staleOldGeometry);
        }

        // Now simulate KWin confining the off-screen window to the left edge of the screen
        const confined = new MockQmlRect(
            screen.x - placedOffScreen.width + 100,
            placedOffScreen.y,
            placedOffScreen.width,
            placedOffScreen.height,
        );
        client0.frameGeometry = confined;

        Assert.equalRects(
            client0.getActualFrameGeometry(),
            placedOffScreen,
            { message: "Off-screen window should be returned to its tiled position instead of sticking to the screen edge" },
        );
    });
});
