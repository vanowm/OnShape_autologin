// ==UserScript==
// @name         OnShape autologin
// @namespace    V@no
// @version      2024-11-28
// @description  Just autologin
// @author       V@no
// @match        https://cad.onshape.com/signin
// @match        https://cad.onshape.com/signin?*
// @icon         https://cad.onshape.com/favicon.png
// @grant        none
// ==/UserScript==

{
	"use strict";

	let timer;
	const observer = new MutationObserver((mutationList, _observer) =>
	{
		for (const mutation of mutationList)
		{
			if (mutation.type === "childList" && //console.log(mutation.target.matches(".os-form-btn-container"), mutation.target);
				mutation.target.matches(".os-form-btn-container:not(.clicked)"))
			{
//					mutation.target.classList.add("clicked");
				clearTimeout(timer);
				const elButton = mutation.target.querySelector(".os-signin-button");
				// const elForm = elButton.closest("form");
				console.log("button", elButton.cloneNode(true));
				console.log("form", elButton.parentNode.parentNode.cloneNode(true));
				timer = setTimeout(() =>
				{
					const button = document.querySelector(".os-signin-button");
					console.log(button === elButton);
					button.disabled = false;
						//button.removeAttribute("disabled");
					const elForm = button.closest("form");
					console.log("form?", elForm);
					const elInput = elForm.querySelector(`input[type="password"]`);
					setTimeout(() =>
					{
						window.focus();
						document.body.focus();
						elInput.focus();
						elInput.click();
						console.log("elInput", elInput.cloneNode(true));
						// elInput.dispatchEvent(new KeyboardEvent("keydown", {
						// 	bubbles: true,
						// 	cancelable: true,
						// 		//key: "c",
						// 	keyCode: 13,
						// 	which: 13,
						// 	shiftKey: false,
						// 	altKey: false,
						// 	ctrlKey: false,
						// 	metaKey: false,
						// 	repeat: false,
						// 	location: KeyboardEvent.DOM_KEY_LOCATION_STANDARD,
						// }));
//							window.focus();
//							document.body.focus();
//							button.focus();
						button.click();
//elForm.submit();
						button.dispatchEvent(new KeyboardEvent("keydown", {
							bubbles: true,
							cancelable: true,
							key: " ",
//								keyCode: 13,
//								which: 13,
							shiftKey: false,
							altKey: false,
							ctrlKey: false,
							metaKey: false,
							repeat: false,
							location: KeyboardEvent.DOM_KEY_LOCATION_STANDARD,
						}));
						console.log("autologin click again");

					}, 3000);
				}, 1000);
			}
				//console.log(mutation);
		}

	});
	observer.observe(document.body, {
		subtree: true,
		childList: true
	});
}