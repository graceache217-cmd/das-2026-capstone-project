export function el(tag, props = {}, children = []) {
    const element = document.createElement(tag);

    for (const [key, value] of Object.entries(props)) {
        element[key] = value;
    }

    for (const child of children) {
        element.append(
            typeof child === "string"
                ? document.createTextNode(child)
                : child
        );
    }

    return element;
}

export function formatMoney(priceCents) {
    return `₦${(priceCents / 100).toLocaleString("en-NG")}`;
}