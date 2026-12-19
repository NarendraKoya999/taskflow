(() => {
  const buttons = document.querySelectorAll("button");
  const status = document.querySelector('[role="status"]');
  const finish = message => {
    status.textContent = message;
    buttons.forEach(button => { button.disabled = false; });
  };
  let widget;
  window.ready = () => {
    if (location.origin !== "https://taskflow-by-narendra.netlify.app") {
      status.textContent = "Use the official TaskFlow site.";
      return;
    }
    finish("Ready to check.");
    buttons.forEach(button => {
      button.onclick = () => {
        if (widget !== undefined) window.turnstile.remove(widget);
        buttons.forEach(b => { b.disabled = true; });
        const action = button.value;
        status.textContent = "Checking " + action + "…";
        widget = window.turnstile.render("#challenge", {
          sitekey:"0x4AAAAAAG0B6240KOYkmanK", action, size:"flexible", retry:"never",
          "error-callback": () => { finish("Challenge failed. Try again."); return true; },
          "expired-callback": () => finish("Challenge expired. Try again."),
          callback: async token => {
            try {
              const result = await fetch("https://kdqirzeoadjfyairdous.supabase.co/functions/v1/taskflow-verify-only",{
                method:"POST",credentials:"omit",redirect:"error",cache:"no-store",
                headers:{"Content-Type":"application/json"},
                body:JSON.stringify({action,token}),signal:AbortSignal.timeout(15000)
              });
              finish(result.status === 204 ? "Verified " + action + ". No submission was saved." : "Verification did not pass.");
            } catch { finish("Verification unavailable. Try again later."); }
          }
        });
      };
    });
  };
})();
