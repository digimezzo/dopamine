async function* mapInOrder(items, concurrency, callback) {
    const pending = [];
    let next = 0;

    const start = () => {
        const index = next++;
        const item = items[index];
        pending.push(
            Promise.resolve()
                .then(() => callback(item))
                .then(
                    (value) => ({ item, index, value }),
                    (error) => ({ item, index, error }),
                ),
        );
    };

    while (next < items.length && pending.length < concurrency) {
        start();
    }

    while (pending.length > 0) {
        const result = await pending.shift();
        if (next < items.length) {
            start();
        }
        yield result;
    }
}

exports.mapInOrder = mapInOrder;
