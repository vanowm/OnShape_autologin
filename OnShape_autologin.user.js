// ==UserScript==
// @name         OnShape auto-login
// @namespace    V@no
// @version      26.2.8
// @description  Enables auto-login to OnShape
// @author       V@no
// @match        https://cad.onshape.com/*
// @match        https://cad.onshape.com/*?*
// @icon         https://cad.onshape.com/favicon.png
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValues
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// ==/UserScript==

{
	"use strict";

	const VERSION = "26.2.8";
	// User-configurable behavior persisted in GM storage.
	/**
	 * @typedef {Object} AutoLoginOptions
	 * @property {boolean} autofillEmail
	 * @property {boolean} autofillPassword
	 * @property {boolean} isDarkModeOS
	 * @property {boolean} isDarkModeBS
	 */
	/** @type {AutoLoginOptions} */
	const options = {
		autofillEmail: GM_getValue("ae", true),
		autofillPassword: GM_getValue("ap", false),
		get isDarkModeOS () {
			return GM_getValue("dos");
		},
		get isDarkModeBS () {
			return GM_getValue("dbs");
		}
	};
	/**
	 * Greasemonkey menu bindings.
	 * @type {{register: () => void, autofillEmail: number|null, autofillPassword: number|null}}
	 */
	// Greasemonkey menu registration with live ON/OFF toggles.
	const menu = {
		register: () =>
		{
			GM_unregisterMenuCommand(menu.autofillEmail);
			GM_unregisterMenuCommand(menu.autofillPassword);
			menu.autofillEmail = GM_registerMenuCommand(`Autofill email ${options.autofillEmail ? "ON" : "OFF"}`, () =>
			{
				options.autofillEmail = !options.autofillEmail;
				GM_setValue("ae", options.autofillEmail);
				if (!options.autofillEmail)
					GM_deleteValues(["e"]);

				menu.register();
			});
			menu.autofillPassword = GM_registerMenuCommand(`Autofill password ${options.autofillPassword ? "ON" : "OFF"}`, () =>
			{
				options.autofillPassword = !options.autofillPassword;
				GM_setValue("ap", options.autofillPassword);
				if (!options.autofillPassword)
					GM_deleteValues(["p"]);

				menu.register();
			});
		},
		autofillEmail: null,
		autofillPassword: null
	};
	menu.register();
	/**
	 * Clears all stored credentials and encryption key.
	 */
	// Stored data reset helper (encryption key + credentials + autologin flag).
	const clearData = () => GM_deleteValues(["k", "e", "p", "a"]);
	/**
	 * Generate a random hex key.
	 * @param {number} [size=32]
	 * @returns {string}
	 */
	// Random key generator used to derive AES key material.
	const randomKey = (size = 32) => [...crypto.getRandomValues(new Uint8Array(size))].map(b => b.toString(16).padStart(2, "0")).join("");
	/**
	 * Returns a persistent random key used for encryption.
	 * @param {boolean} [n] Force regeneration when true.
	 * @returns {string}
	 */
	const getKey = n =>
	{
		let key = GM_getValue("k");
		if (n || !key || localStorage.getItem("autologin") !== GM_getValue("a"))
		{
	// Text <-> bytes helpers for WebCrypto.
	const enc = new TextEncoder();
	const dec = new TextDecoder();
		}
		GM_setValue("k", key);
		return key;
	};
	getKey();
	let email = GM_getValue("e");

	const enc = new TextEncoder();
	const dec = new TextDecoder();

	/**
	 * Derive an AES-GCM key from a password and salt.
	 * @param {string} password
	 * @param {Uint8Array} salt
	 * @returns {Promise<CryptoKey>}
	 */
	// PBKDF2 -> AES-GCM key derivation.
	const deriveKey = async (password, salt) => {
		const baseKey = await crypto.subtle.importKey(
			"raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]
		);
		return crypto.subtle.deriveKey(
			{ name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" },
			baseKey,
			{ name: "AES-GCM", length: 256 },
			false,
			["encrypt", "decrypt"]
		);
	};

	/**
	 * Encrypt a string and return Base64 payload.
	 * Payload layout: [salt(16)][iv(12)][ciphertext].
	 * @param {string} plainText
	 * @returns {Promise<string>}
	 */
	// Encrypts string to Base64 payload (salt + iv + ciphertext).
	const encryptString = async (plainText) => {
		const salt = crypto.getRandomValues(new Uint8Array(16));
		const iv = crypto.getRandomValues(new Uint8Array(12));
		const key = await deriveKey(getKey(), salt);
		const cipher = await crypto.subtle.encrypt(
			{ name: "AES-GCM", iv },
			key,
			enc.encode(plainText)
		);
		const payload = new Uint8Array([...salt, ...iv, ...new Uint8Array(cipher)]);
		return btoa(String.fromCharCode(...payload));
	};

	/**
	 * Decrypt a Base64 payload created by encryptString.
	 * @param {string} b64
	 * @returns {Promise<string|null>}
	 */
	// Decrypts Base64 payload to string or null on failure.
	const decryptString = async (b64) => {
		let result;
		try
		{
			const data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
			const salt = data.slice(0, 16);
			const iv = data.slice(16, 28);
			const cipher = data.slice(28);
			const key = await deriveKey(getKey(), salt);
			result = await crypto.subtle.decrypt(
				{ name: "AES-GCM", iv },
				key,
				cipher
			);
		}
		catch
		{
			return null;
		}
		return dec.decode(result);
	};

	/**
	 * Set input value via native setter to trigger framework listeners.
	 * @param {HTMLInputElement|HTMLTextAreaElement} element
	 * @param {string} value
	 */
	// Uses native value setter to trigger Angular/React listeners.
	const setNativeValue = (element, value) =>
	{
		const descriptor = Object.getOwnPropertyDescriptor(element.__proto__, "value");
		const setter = descriptor && descriptor.set;
		if (setter)
			setter.call(element, value);
		else
			element.value = value;
		element.dispatchEvent(new Event("input", { bubbles: true }));
		element.dispatchEvent(new Event("change", { bubbles: true }));
	};

	let elEmail = document.querySelector("input[name=username]");
	// Cached DOM nodes for the login form.
	const formSelector = "form[name=osForm]"; // OnShape login form
	let elSignInForm = document.querySelector("username-password > " + formSelector);

	/**
	 * Watches for login form nodes, handles autofill and storage updates.
	 */
	const DOM_observer = new MutationObserver(async (mutationList, _observer) =>
	{
		for (const mutation of mutationList)
		{
			if (mutation.type !== "childList")
				continue;

			const node = mutation.target;
			if (!document.body.classList.contains("al-logout"))
			{
				const elLogout = node.querySelector("a[data-automation=sign-out-button]");
				if (elLogout)
				{
					document.body.classList.add("al-logout");
					elLogout.addEventListener("click", () =>
					{
						console.log("Logged out, clearing data");
						clearData();
					});
				}
			}
			//we can't just use found form, because it can be replaced with a new one
			if (node.matches(formSelector))
				elSignInForm = node;

			if (elSignInForm)
			{
				if (options.autofillEmail && email && !elSignInForm.classList.contains("al-email"))
				{
					elEmail = node.querySelector("input[name=username]:not(.al-processed)") || elEmail;
					if (elEmail)
					{
						elSignInForm?.classList.add("al-email");
						elEmail.classList.add("al-processed");
						console.log("Autofill email");
						const email = await decryptString(GM_getValue("e"));
						if (!email)
						{
							clearData();
							continue;
						}
						setNativeValue(elEmail, email);
						elEmail.dispatchEvent(new KeyboardEvent("keypress", {
							key: "Enter",
							code: 13,
							keyCode: 13,
							which: 13,
							bubbles: true,
							cancelable: true
						}));
						continue;
					}
				}
				const elPassword = document.querySelector("#password-input-sigin:not(.al-processed)");
				if (elPassword)
				{
					const elSignInButton = document.querySelector(".os-signin-button");
					if (elSignInButton)
					{
						console.log("Enabling signin button");
						elSignInButton.disabled = false;
					}
					console.log("Found password input");

					elPassword.classList.add("al-processed");
					elPassword.addEventListener("input", async evt =>
					{
						if (!evt.target.value)
							return;

						getKey(true);
						const autologin = randomKey(16);
						localStorage.setItem("autologin", autologin);
						GM_setValue("a", autologin);
						if (options.autofillEmail)
							GM_setValue("e", await encryptString(evt.target.form.elements.email.value));

						if (options.autofillPassword)
						{
							GM_setValue("p", await encryptString(evt.target.value));
							elSignInButton?.click();
						}

					});
					elSignInForm.classList.add("al-password");
					const password = GM_getValue("p");
					if (options.autofillPassword && password)
					{
						const decryptedPassword = await decryptString(password);
						if (!decryptedPassword)
						{
							clearData();
							return;
						}
						console.log("Autofill password");
						setNativeValue(elPassword, decryptedPassword);
					}

				}
				if (elEmail || elPassword)
				{
					elSignInForm.classList.add("al-processed");
					elSignInForm = null;
				}
			}
		}

	});

	DOM_observer.observe(document.body, {
		subtree: true,
		childList: true
	});

	/**
	 * Persists and restores theme attributes on <body>.
	 */
	const BODY_observer = new MutationObserver((mutationList, _observer) =>
	{
		for (const mutation of mutationList)
		{
			if (mutation.type !== "attributes")
				continue;

			const attr = mutation.attributeName;
			const value = mutation.target.getAttribute(attr);
			if (!mutation.oldValue)
			{
				if (attr === "data-os-theme")
					mutation.target.setAttribute(attr, options.isDarkModeOS);
				else if (attr === "data-bs-theme")
					mutation.target.setAttribute(attr, options.isDarkModeBS);
				continue;
			}

			if (value === undefined)
				continue;

			if (attr === "data-os-theme")
				GM_setValue("dos", value);
			else if (attr === "data-bs-theme")
				GM_setValue("dbs", value);

		}
	});

	BODY_observer.observe(document.body, {
		attributes: true,
		attributeFilter: ["data-os-theme", "data-bs-theme"],
		attributeOldValue: true
	});
	console.log(`OnShape auto-login v${VERSION} loaded`);
}