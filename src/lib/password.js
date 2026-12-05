import {
    randomBytes,
    scrypt as scryptCallback,
    timingSafeEqual
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

const KEY_LENGTH = 64;
const COST = 16384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;

export async function hashPassword(password) {
    if (typeof password !== "string" || password.length < 8) {
        throw new TypeError("Password must contain at least 8 characters.");
    }

    const salt = randomBytes(16);

    const derivedKey = await scrypt(password, salt, KEY_LENGTH, {
        N: COST,
        r: BLOCK_SIZE,
        p: PARALLELIZATION
    });

    return [
        "scrypt",
        COST,
        BLOCK_SIZE,
        PARALLELIZATION,
        salt.toString("hex"),
        derivedKey.toString("hex")
    ].join("$");
}

export async function verifyPassword(password, storedHash) {
    if (typeof password !== "string" || typeof storedHash !== "string") {
        return false;
    }

    const parts = storedHash.split("$");

    if (parts.length !== 6 || parts[0] !== "scrypt") {
        return false;
    }

    const [, cost, blockSize, parallelization, saltHex, hashHex] = parts;

    if (
        !/^\d+$/.test(cost) ||
        !/^\d+$/.test(blockSize) ||
        !/^\d+$/.test(parallelization) ||
        !/^[a-f0-9]{32}$/i.test(saltHex) ||
        !/^[a-f0-9]{128}$/i.test(hashHex)
    ) {
        return false;
    }

    try {
        const expected = Buffer.from(hashHex, "hex");
        const actual = await scrypt(
            password,
            Buffer.from(saltHex, "hex"),
            expected.length,
            {
                N: Number(cost),
                r: Number(blockSize),
                p: Number(parallelization)
            }
        );

        return timingSafeEqual(actual, expected);
    } catch {
        return false;
    }
}