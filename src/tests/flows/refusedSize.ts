tests.register("Off-screen window that refuses its size doesn't get stuck on the screen edge", 20, () => {
    const config = getDefaultConfig();
    const { workspaceMock } = init(config);

    timeControl(addTime => {
        const width = tilingArea.width;
        const clients = workspaceMock.createClientsWithWidths(width, width, width, width);
        const [refusingClient] = clients;
        const refusedHeight = tilingArea.height - 2;
        refusingClient.maxClientHeight = refusedHeight;
        refusingClient.frameGeometry = refusingClient.getFrameGeometryCopy();

        function assertPlacement(focusedIndex: number) {
            clients.forEach((client, i) => {
                Assert.equalRects(
                    client.getActualFrameGeometry(),
                    new MockQmlRect(
                        tilingArea.x + (i - focusedIndex) * (width + gapH),
                        tilingArea.y,
                        width,
                        client === refusingClient ? refusedHeight : tilingArea.height,
                    ),
                    { message: `Client ${i} should be in its place in the grid when client ${focusedIndex} is focused` },
                );
            });
        }

        for (const focusedIndex of [0, 3, 1, 2, 0, 2, 3]) {
            // all of this happens within a single rate limiter interval
            workspaceMock.activeWindow = clients[focusedIndex];
            assertPlacement(focusedIndex);
        }
    });
});
