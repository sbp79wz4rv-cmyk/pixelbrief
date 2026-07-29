(() => {
  "use strict";

  if (window.__pixelBriefController) {
    window.__pixelBriefController.toggle();
    return;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  const ACCENT = "#8fe5c0";
  const ACCENT_DARK = "#102d26";
  const LOCKED_REGION_RULE = "这是严格的局部编辑任务。只允许修改标记为‘修改区’的内容。标记为‘保护区’以及所有未标注区域均为锁定区域，禁止发生任何变化。";
  const EDIT_COLOR = "#ff4d4f";
  const PROTECT_COLOR = "#2684ff";
  const ANNOTATION_COLORS = [
    { name: "红色", value: "#ff4d4f" },
    { name: "黄色", value: "#ffd43b" },
    { name: "蓝色", value: "#2684ff" },
    { name: "黑色", value: "#111827" },
    { name: "白色", value: "#f8fafc" },
    { name: "绿色", value: ACCENT }
  ];
  const ANNOTATION_WIDTHS = [
    { name: "细", value: 3 },
    { name: "中", value: 5 },
    { name: "粗", value: 8 },
    { name: "特粗", value: 12 }
  ];
  const UI_SIZES = [
    { id: "normal", label: "100%" },
    { id: "comfortable", label: "120%" },
    { id: "large", label: "140%" }
  ];
  const EXPAND_RATIOS = [
    { id: "1:1", width: 1, height: 1 },
    { id: "2:3", width: 2, height: 3 },
    { id: "3:2", width: 3, height: 2 },
    { id: "3:4", width: 3, height: 4 },
    { id: "4:3", width: 4, height: 3 },
    { id: "4:5", width: 4, height: 5 },
    { id: "5:4", width: 5, height: 4 },
    { id: "9:16", width: 9, height: 16 },
    { id: "16:9", width: 16, height: 9 }
  ];
  const UI_SIZE_STORAGE_KEY = "pixelbrief-ui-size";

  function calculateExpandedDimensions(sourceWidth, sourceHeight, ratio) {
    if (!sourceWidth || !sourceHeight || !ratio) return null;
    const scale = Math.max(
      Math.ceil(sourceWidth / ratio.width),
      Math.ceil(sourceHeight / ratio.height)
    );
    return { width: scale * ratio.width, height: scale * ratio.height };
  }

  class PixelBriefController {
    constructor() {
      this.enabled = true;
      this.activeImage = null;
      this.hoverTargetImage = null;
      this.editor = null;
      this.listeners = [];
      this.createHoverAction();
      this.bindPageEvents();
      this.bindRuntime();
      this.observePageImages();
      this.hoverHost.dataset.pixelbriefReady = "true";
      requestAnimationFrame(() => this.refreshCandidate());
      setTimeout(() => this.refreshCandidate(), 500);
      this.toast("PixelBrief 已启用。将鼠标移到大图上开始标注。");
    }

    bindRuntime() {
      if (!globalThis.chrome?.runtime?.onMessage?.addListener) return;
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message?.type !== "PIXELBRIEF_TOGGLE") return false;
        this.toggle();
        sendResponse({ enabled: this.enabled });
        return false;
      });
    }

    bindPageEvents() {
      this.listen(document, "pointerover", (event) => this.onPointerOver(event), true);
      this.listen(document, "pointerout", (event) => this.onPointerOut(event), true);
      this.listen(document, "load", (event) => {
        if (event.target instanceof HTMLImageElement) this.refreshCandidate();
      }, true);
      this.listen(window, "scroll", () => this.refreshCandidate(), true);
      this.listen(window, "resize", () => this.refreshCandidate());
    }

    observePageImages() {
      this.pageObserver = new MutationObserver(() => {
        clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(() => this.refreshCandidate(), 120);
      });
      this.pageObserver.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    }

    refreshCandidate() {
      if (!this.enabled || this.editor) return;
      if (this.hoverTargetImage?.isConnected && this.hoverButton.style.display !== "none" && this.isCandidateImage(this.hoverTargetImage)) {
        this.activeImage = this.hoverTargetImage;
        this.positionHoverAction();
        return;
      }
      const candidates = Array.from(document.images)
        .filter((image) => this.isCandidateImage(image))
        .map((image) => {
          const rect = image.getBoundingClientRect();
          const visibleWidth = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
          const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
          return { image, score: visibleWidth * visibleHeight };
        })
        .sort((a, b) => b.score - a.score);
      if (!candidates.length) {
        this.activeImage = null;
        this.hoverButton.style.display = "none";
        return;
      }
      this.activeImage = candidates[0].image;
      this.hoverTargetImage = this.activeImage;
      this.hoverButton.style.display = "inline-flex";
      this.positionHoverAction();
    }

    listen(target, event, handler, options) {
      target.addEventListener(event, handler, options);
      this.listeners.push(() => target.removeEventListener(event, handler, options));
    }

    createHoverAction() {
      this.hoverHost = document.createElement("div");
      this.hoverHost.id = "pixelbrief-hover-host";
      this.hoverHost.style.cssText = "all:initial;position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483600;";
      this.hoverRoot = this.hoverHost;
      this.hoverRoot.innerHTML = `
        <style>
          #pixelbrief-hover-host .edit-image {
            position: fixed;
            display: none;
            align-items: center;
            gap: 8px;
            height: 38px;
            padding: 0 14px;
            border: 1px solid rgba(233, 247, 242, .16);
            border-radius: 12px;
            background: rgba(24, 27, 26, .92);
            color: #edf5f1;
            box-shadow: 0 14px 34px rgba(8, 12, 11, .28), inset 0 1px 0 rgba(255, 255, 255, .08);
            font: 600 13px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            letter-spacing: .01em;
            cursor: pointer;
            pointer-events: auto;
            transform-origin: top right;
            transition: transform .18s ease, background .18s ease, opacity .18s ease;
          }
          #pixelbrief-hover-host .edit-image:hover { background: #242a28; transform: translateY(-1px); }
          #pixelbrief-hover-host .edit-image:active { transform: translateY(0) scale(.98); }
          #pixelbrief-hover-host .edit-image:focus-visible { outline: 2px solid ${ACCENT}; outline-offset: 3px; }
          #pixelbrief-hover-host .mark {
            width: 14px;
            height: 14px;
            border: 1.6px solid ${ACCENT};
            border-radius: 4px;
            position: relative;
            box-sizing: border-box;
          }
          #pixelbrief-hover-host .mark::after {
            content: "";
            position: absolute;
            width: 4px;
            height: 4px;
            right: -3px;
            bottom: -3px;
            border-radius: 50%;
            background: ${ACCENT};
          }
          #pixelbrief-hover-host .toast {
            position: fixed;
            left: 50%;
            bottom: 28px;
            max-width: min(520px, calc(100vw - 32px));
            padding: 11px 15px;
            border: 1px solid rgba(255, 255, 255, .12);
            border-radius: 12px;
            background: rgba(24, 27, 26, .96);
            color: #e8f1ed;
            box-shadow: 0 16px 38px rgba(7, 10, 9, .34);
            font: 500 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            pointer-events: none;
            opacity: 0;
            transform: translate(-50%, 12px);
            transition: opacity .2s ease, transform .2s ease;
          }
          #pixelbrief-hover-host .toast.show { opacity: 1; transform: translate(-50%, 0); }
          @media (prefers-reduced-motion: reduce) {
            #pixelbrief-hover-host .edit-image, #pixelbrief-hover-host .toast { transition: none; }
          }
        </style>
        <button class="edit-image" type="button" aria-label="标注并修改这张图片">
          <span class="mark" aria-hidden="true"></span>
          <span>标注修改</span>
        </button>
        <div class="toast" role="status" aria-live="polite"></div>
      `;
      document.documentElement.appendChild(this.hoverHost);
      this.hoverButton = this.hoverRoot.querySelector(".edit-image");
      this.toastNode = this.hoverRoot.querySelector(".toast");
      this.hoverButton.addEventListener("click", () => {
        const targetImage = this.hoverTargetImage || this.activeImage;
        if (targetImage) this.openEditor(targetImage);
      });
      this.hoverButton.addEventListener("pointerenter", () => clearTimeout(this.hideTimer));
      this.hoverButton.addEventListener("pointerleave", () => this.scheduleHide());
    }

    onPointerOver(event) {
      if (!this.enabled || this.editor) return;
      const image = event.target?.closest?.("img");
      if (!image || !this.isCandidateImage(image)) return;
      this.activeImage = image;
      this.hoverTargetImage = image;
      clearTimeout(this.hideTimer);
      this.positionHoverAction();
      this.hoverButton.style.display = "inline-flex";
    }

    onPointerOut(event) {
      if (!this.activeImage || this.editor) return;
      const image = event.target?.closest?.("img");
      if (!image || image !== this.hoverTargetImage) return;
      const next = event.relatedTarget;
      if (next instanceof Node && (image.contains(next) || this.hoverButton.contains(next))) return;
      this.scheduleHide();
    }

    scheduleHide() {
      clearTimeout(this.hideTimer);
      this.hideTimer = setTimeout(() => {
        if (!this.editor) {
          this.hoverButton.style.display = "none";
          this.hoverTargetImage = null;
        }
      }, 180);
    }

    isCandidateImage(image) {
      if (image.dataset.pixelbriefIgnore === "true") return false;
      const rect = image.getBoundingClientRect();
      const shortEdge = Math.min(rect.width, rect.height);
      const longEdge = Math.max(rect.width, rect.height);
      const renderedArea = rect.width * rect.height;
      if (shortEdge < 120 || longEdge < 260 || renderedArea < 30000) return false;
      if ((image.naturalWidth || 0) < 320 || (image.naturalHeight || 0) < 240) return false;
      if (image.closest("nav, header")) return false;
      return rect.bottom > 0 && rect.top < window.innerHeight;
    }

    positionHoverAction() {
      const targetImage = this.hoverTargetImage || this.activeImage;
      if (!targetImage || this.hoverButton.style.display === "none") return;
      const rect = targetImage.getBoundingClientRect();
      const top = Math.max(12, rect.top + 12);
      const left = Math.min(window.innerWidth - 134, Math.max(12, rect.right - 126));
      this.hoverButton.style.top = `${top}px`;
      this.hoverButton.style.left = `${left}px`;
    }

    async openEditor(image) {
      const selectedImage = image;
      this.hoverButton.style.display = "none";
      this.toast("正在打开标注台。");
      const rect = image.getBoundingClientRect();
      const sourceUrl = image.currentSrc || image.src;
      const fallback = await this.captureImageFallback(rect).catch(() => null);
      this.editor = new PixelBriefEditor({
        sourceUrl,
        fallback,
        naturalWidth: image.naturalWidth || Math.round(rect.width),
        naturalHeight: image.naturalHeight || Math.round(rect.height),
        onClose: () => {
          this.editor = null;
          this.activeImage = null;
          requestAnimationFrame(() => this.refreshCandidate());
        },
        onApply: async (prompt, targetBlob) => {
          const attached = await this.attachTargetImage(targetBlob);
          const result = this.insertPrompt(prompt);
          if (result.ok) {
            if (attached) {
              this.toast(result.appended ? "所选原图已附带，修改指令已追加。" : "所选原图和修改指令已回填。发送前请确认附件正确。");
            } else {
              await copyImage(targetBlob).catch(() => null);
              this.toast("未能自动附带原图，目标原图已复制。请粘贴到本条消息后再发送。");
            }
            return true;
          }
          await copyText(prompt);
          this.toast("没有找到 ChatGPT 输入框，指令已复制到剪贴板。");
          return false;
        },
        notify: (message) => this.toast(message)
      });
      this.activeImage = selectedImage;
      this.hoverTargetImage = selectedImage;
    }

    async attachTargetImage(blob) {
      if (!(blob instanceof Blob)) return false;
      const promptInput = this.findPromptInput();
      const promptForm = promptInput?.closest?.("form");
      const inputs = Array.from(document.querySelectorAll("input[type='file']"))
        .filter((input) => !input.disabled)
        .sort((a, b) => {
          const score = (input) =>
            (promptForm?.contains(input) ? 4 : 0) +
            (input.accept.includes("image") ? 2 : 0) +
            (!input.accept ? 1 : 0);
          return score(b) - score(a);
        });
      const input = inputs.find((candidate) => !candidate.accept || candidate.accept.includes("image"));
      if (!input || typeof DataTransfer === "undefined" || typeof File === "undefined") return false;
      try {
        const transfer = new DataTransfer();
        transfer.items.add(new File([blob], "PixelBrief-target.png", { type: "image/png" }));
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "files")?.set;
        if (setter) setter.call(input, transfer.files);
        else input.files = transfer.files;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 80));
        return true;
      } catch (error) {
        console.warn("PixelBrief target image attachment failed", error);
        return false;
      }
    }

    async captureImageFallback(rect) {
      if (!globalThis.chrome?.runtime?.sendMessage) return null;
      const response = await chrome.runtime.sendMessage({ type: "PIXELBRIEF_CAPTURE_VIEWPORT" });
      if (!response?.ok || !response.dataUrl) return null;

      const screenshot = await loadImage(response.dataUrl);
      const scaleX = screenshot.naturalWidth / window.innerWidth;
      const scaleY = screenshot.naturalHeight / window.innerHeight;
      const left = Math.max(0, rect.left);
      const top = Math.max(0, rect.top);
      const right = Math.min(window.innerWidth, rect.right);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      const visibleWidth = Math.max(1, right - left);
      const visibleHeight = Math.max(1, bottom - top);
      const coverage = (visibleWidth * visibleHeight) / Math.max(1, rect.width * rect.height);

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(visibleWidth * scaleX);
      canvas.height = Math.round(visibleHeight * scaleY);
      const context = canvas.getContext("2d");
      context.drawImage(
        screenshot,
        Math.round(left * scaleX),
        Math.round(top * scaleY),
        canvas.width,
        canvas.height,
        0,
        0,
        canvas.width,
        canvas.height
      );
      return { dataUrl: canvas.toDataURL("image/png"), coverage };
    }

    insertPrompt(prompt) {
      const input = this.findPromptInput();
      if (!input) return { ok: false, appended: false };
      input.focus();

      if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
        const previous = input.value.trim();
        const value = previous ? `${input.value}\n\n${prompt}` : prompt;
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set;
        if (setter) setter.call(input, value);
        else input.value = value;
        input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: prompt }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return { ok: true, appended: Boolean(previous) };
      }

      const previous = input.textContent?.trim() || "";
      placeCaretAtEnd(input);
      const insertion = previous ? `\n\n${prompt}` : prompt;
      let inserted = false;
      try {
        inserted = document.execCommand("insertText", false, insertion);
      } catch {
        inserted = false;
      }
      if (!inserted || !input.textContent?.includes(prompt.slice(0, 24))) {
        input.textContent = previous ? `${input.textContent}\n\n${prompt}` : prompt;
        input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: insertion }));
      }
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true, appended: Boolean(previous) };
    }

    findPromptInput() {
      const selectors = [
        "#prompt-textarea",
        "textarea[data-id='root']",
        "form textarea",
        "[contenteditable='true'][data-lexical-editor='true']",
        "[contenteditable='true'][role='textbox']"
      ];
      return selectors
        .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
        .filter((node, index, all) => all.indexOf(node) === index)
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 180 && rect.height > 20 && rect.bottom > 0;
        })
        .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0] || null;
    }

    toggle() {
      if (this.editor) {
        this.editor.close();
        this.enabled = false;
      } else {
        this.enabled = !this.enabled;
      }
      this.hoverButton.style.display = "none";
      this.toast(this.enabled ? "PixelBrief 已启用。" : "PixelBrief 已关闭。");
    }

    toast(message) {
      clearTimeout(this.toastTimer);
      this.toastNode.textContent = message;
      this.toastNode.classList.add("show");
      this.toastTimer = setTimeout(() => this.toastNode.classList.remove("show"), 2800);
    }
  }

  class PixelBriefEditor {
    constructor(options) {
      this.options = options;
      this.annotations = [];
      this.history = [];
      this.future = [];
      this.selectedId = null;
      this.tool = "region";
      this.intent = "edit";
      this.mode = "annotate";
      this.aspectRatio = "1:1";
      this.annotationColor = ANNOTATION_COLORS[0].value;
      this.annotationWidth = ANNOTATION_WIDTHS[1].value;
      this.zoom = 1;
      this.pan = { x: 0, y: 0 };
      this.drag = null;
      this.uiSize = this.restoreUiSize();
      this.globalNote = "保持未标注区域的构图、人物、物体、文字、位置、比例、光线、色彩、材质、清晰度和整体风格完全不变。禁止新增、删除、移动、缩放或重绘任何未标注内容。";
      this.draftKey = `pixelbrief-draft-${simpleHash(options.sourceUrl || "image")}`;
      this.restoreDraft();
      this.mount();
    }

    mount() {
      this.host = document.createElement("div");
      this.host.id = "pixelbrief-editor-host";
      this.host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483640;";
      this.root = this.host.attachShadow({ mode: "open" });
      this.root.innerHTML = `<style>${editorStyles()}</style>${editorTemplate()}`;
      this.root.querySelector(".editor-shell").dataset.uiSize = this.uiSize;
      this.root.querySelector(".editor-shell").dataset.editorMode = this.mode;
      document.documentElement.appendChild(this.host);
      this.previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";

      this.nodes = {
        close: this.root.querySelector("[data-action='close']"),
        viewport: this.root.querySelector(".canvas-area"),
        stage: this.root.querySelector(".image-stage"),
        image: this.root.querySelector(".source-image"),
        overlay: this.root.querySelector(".annotation-layer"),
        preview: this.root.querySelector(".preview-layer"),
        status: this.root.querySelector(".image-status"),
        inspectorEmpty: this.root.querySelector(".inspector-empty"),
        inspectorForm: this.root.querySelector(".inspector-form"),
        selectedLabel: this.root.querySelector(".selected-label"),
        instruction: this.root.querySelector(".instruction-input"),
        instructionLabel: this.root.querySelector(".instruction-label"),
        instructionHelp: this.root.querySelector(".instruction-help"),
        modeButtons: Array.from(this.root.querySelectorAll("[data-editor-mode]")),
        ratioButtons: Array.from(this.root.querySelectorAll("[data-aspect-ratio]")),
        sourceDimensions: this.root.querySelector(".source-dimensions"),
        targetDimensions: this.root.querySelector(".target-dimensions"),
        expandDirection: this.root.querySelector(".expand-direction"),
        colors: Array.from(this.root.querySelectorAll("[data-annotation-color]")),
        widths: Array.from(this.root.querySelectorAll("[data-annotation-width]")),
        intents: Array.from(this.root.querySelectorAll("[data-intent]")),
        duplicateButton: this.root.querySelector("[data-action='duplicate']"),
        deleteButton: this.root.querySelector("[data-action='delete']"),
        list: this.root.querySelector(".annotation-list"),
        count: this.root.querySelector(".annotation-count"),
        briefTitle: this.root.querySelector(".brief-title-text"),
        policyLock: this.root.querySelector(".policy-lock"),
        globalNote: this.root.querySelector(".global-note"),
        copyPrompt: this.root.querySelector("[data-action='copy-prompt']"),
        copyImage: this.root.querySelector("[data-action='copy-image']"),
        apply: this.root.querySelector("[data-action='apply']"),
        undo: this.root.querySelector("[data-action='undo']"),
        redo: this.root.querySelector("[data-action='redo']"),
        uiSizeLabel: this.root.querySelector(".ui-size-label"),
        zoomLabel: this.root.querySelector(".zoom-label"),
        loading: this.root.querySelector(".loading-state")
      };

      this.bindEditorEvents();
      this.updateUiSizeControls();
      this.nodes.globalNote.value = this.globalNote;
      this.loadSourceImage();
      this.syncIntentButtons();
      this.setTool("region");
      this.syncModeUi();
      this.render();
      if (this.restoredDraft) setTimeout(() => this.options.notify("已恢复这张图片上次未完成的标注草稿。"), 120);
    }

    bindEditorEvents() {
      this.nodes.close.addEventListener("click", () => this.close());
      this.root.querySelectorAll("[data-tool]").forEach((button) => {
        button.addEventListener("click", () => this.setTool(button.dataset.tool));
      });
      this.nodes.modeButtons.forEach((button) => {
        button.addEventListener("click", () => this.setMode(button.dataset.editorMode));
      });
      this.nodes.ratioButtons.forEach((button) => {
        button.addEventListener("click", () => this.setAspectRatio(button.dataset.aspectRatio));
      });
      this.nodes.intents.forEach((button) => {
        button.addEventListener("click", () => this.setIntent(button.dataset.intent, button.dataset.intentScope !== "new"));
      });
      this.nodes.overlay.addEventListener("pointerdown", (event) => this.onPointerDown(event));
      this.nodes.overlay.addEventListener("pointermove", (event) => this.onPointerMove(event));
      this.nodes.overlay.addEventListener("pointerup", (event) => this.onPointerUp(event));
      this.nodes.overlay.addEventListener("pointercancel", () => this.cancelDrag());
      this.nodes.viewport.addEventListener("wheel", (event) => this.onWheel(event), { passive: false });

      this.nodes.instruction.addEventListener("input", () => {
        const annotation = this.selectedAnnotation();
        if (!annotation) return;
        annotation.instruction = this.nodes.instruction.value;
        this.renderList();
        this.updateActions();
        this.saveDraft();
      });
      this.nodes.globalNote.addEventListener("input", () => {
        this.globalNote = this.nodes.globalNote.value;
        this.saveDraft();
      });
      this.nodes.colors.forEach((button) => {
        button.addEventListener("click", () => this.setAnnotationColor(button.dataset.annotationColor));
      });
      this.nodes.widths.forEach((button) => {
        button.addEventListener("click", () => this.setAnnotationWidth(Number(button.dataset.annotationWidth)));
      });
      this.nodes.duplicateButton.addEventListener("click", () => this.duplicateSelected());
      this.nodes.deleteButton.addEventListener("click", () => this.deleteSelected());
      this.nodes.undo.addEventListener("click", () => this.undo());
      this.nodes.redo.addEventListener("click", () => this.redo());
      this.root.querySelector("[data-action='ui-smaller']").addEventListener("click", () => this.changeUiSize(-1));
      this.root.querySelector("[data-action='ui-larger']").addEventListener("click", () => this.changeUiSize(1));
      this.root.querySelector("[data-action='zoom-in']").addEventListener("click", () => this.setZoom(this.zoom + 0.15));
      this.root.querySelector("[data-action='zoom-out']").addEventListener("click", () => this.setZoom(this.zoom - 0.15));
      this.root.querySelector("[data-action='zoom-fit']").addEventListener("click", () => {
        this.pan = { x: 0, y: 0 };
        this.setZoom(1);
      });
      this.nodes.copyPrompt.addEventListener("click", async () => {
        if (!this.validateAnnotations()) return;
        await copyText(this.buildPrompt());
        this.options.notify(this.mode === "expand" ? "画幅扩展指令已复制。" : "结构化修改指令已复制。");
      });
      this.nodes.copyImage.addEventListener("click", () => this.copyAnnotatedImage());
      this.nodes.apply.addEventListener("click", async () => {
        if (!this.validateAnnotations()) return;
        const originalLabel = this.nodes.apply.textContent;
        this.nodes.apply.disabled = true;
        this.nodes.apply.textContent = this.mode === "expand" ? "正在绑定扩图原图" : "正在绑定所选原图";
        try {
          const targetBlob = await this.buildSourceBlob();
          const applied = await this.options.onApply(this.buildPrompt(), targetBlob);
          if (applied) this.close();
        } catch (error) {
          console.warn("PixelBrief target image export failed", error);
          this.options.notify("无法读取所选原图。请先确保图片完整显示，再重新标注。");
        } finally {
          if (this.nodes.apply?.isConnected) {
            this.nodes.apply.textContent = originalLabel;
            this.updateActions();
          }
        }
      });

      this.keyHandler = (event) => {
        if (!this.host.isConnected) return;
        const editing = event.composedPath().some((target) => isEditableKeyboardTarget(target));
        if (event.key === "Escape" && !editing) this.close();
        if (editing) return;
        if (this.mode === "expand") return;
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
          event.preventDefault();
          event.shiftKey ? this.redo() : this.undo();
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
          event.preventDefault();
          this.duplicateSelected();
        }
        if (event.key === "Backspace" || event.key === "Delete") {
          event.preventDefault();
          this.deleteSelected();
        }
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) && this.selectedId) {
          event.preventDefault();
          const step = event.shiftKey ? 16 : 4;
          this.nudgeSelected(
            event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0,
            event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0
          );
        }
        const shortcuts = { v: "select", h: "hand", r: "region", l: "lasso", m: "mark", a: "arrow", b: "brush", e: "eraser" };
        const tool = !event.metaKey && !event.ctrlKey && !event.altKey ? shortcuts[event.key.toLowerCase()] : null;
        if (tool) this.setTool(tool);
      };
      document.addEventListener("keydown", this.keyHandler, true);

      this.resizeObserver = new ResizeObserver(() => this.fitStage());
      this.resizeObserver.observe(this.nodes.viewport);
    }

    restoreUiSize() {
      try {
        const stored = localStorage.getItem(UI_SIZE_STORAGE_KEY);
        if (UI_SIZES.some((size) => size.id === stored)) return stored;
      } catch {
        // Fall back to viewport detection when site storage is unavailable.
      }
      if (window.innerWidth >= 2200 && window.innerHeight >= 1200) return "large";
      if (window.innerWidth >= 1500 && window.innerHeight >= 850) return "comfortable";
      return "normal";
    }

    changeUiSize(direction) {
      const currentIndex = Math.max(0, UI_SIZES.findIndex((size) => size.id === this.uiSize));
      const nextIndex = clamp(currentIndex + direction, 0, UI_SIZES.length - 1);
      this.uiSize = UI_SIZES[nextIndex].id;
      this.root.querySelector(".editor-shell").dataset.uiSize = this.uiSize;
      try {
        localStorage.setItem(UI_SIZE_STORAGE_KEY, this.uiSize);
      } catch {
        // UI scaling still works for the current session without persistence.
      }
      this.updateUiSizeControls();
      requestAnimationFrame(() => this.fitStage());
    }

    updateUiSizeControls() {
      const index = Math.max(0, UI_SIZES.findIndex((size) => size.id === this.uiSize));
      this.nodes.uiSizeLabel.textContent = UI_SIZES[index].label;
      this.root.querySelector("[data-action='ui-smaller']").disabled = index === 0;
      this.root.querySelector("[data-action='ui-larger']").disabled = index === UI_SIZES.length - 1;
    }

    selectedAspectRatio() {
      return EXPAND_RATIOS.find((ratio) => ratio.id === this.aspectRatio) || EXPAND_RATIOS[0];
    }

    setMode(mode) {
      if (mode !== "annotate" && mode !== "expand") return;
      this.mode = mode;
      this.drag = null;
      this.nodes.preview.replaceChildren(createArrowDefs());
      this.syncModeUi();
      this.render();
      requestAnimationFrame(() => this.fitStage());
    }

    setAspectRatio(aspectRatio) {
      if (!EXPAND_RATIOS.some((ratio) => ratio.id === aspectRatio)) return;
      this.aspectRatio = aspectRatio;
      this.syncModeUi();
      this.render();
      requestAnimationFrame(() => this.fitStage());
    }

    syncModeUi() {
      const shell = this.root.querySelector(".editor-shell");
      shell.dataset.editorMode = this.mode;
      this.root.querySelectorAll("[data-tool], [data-intent-scope='new']").forEach((button) => {
        button.disabled = this.mode === "expand";
      });
      this.nodes.modeButtons.forEach((button) => {
        const active = button.dataset.editorMode === this.mode;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
      });
      this.nodes.ratioButtons.forEach((button) => {
        const active = button.dataset.aspectRatio === this.aspectRatio;
        button.classList.toggle("active", active);
        button.setAttribute("aria-checked", String(active));
      });
      if (this.mode === "expand") {
        this.root.querySelector(".current-tool").textContent = "扩展画幅";
        this.nodes.apply.textContent = "附带原图并扩展画幅";
      } else {
        this.setTool(this.tool);
        this.nodes.apply.textContent = "附带所选原图并回填";
      }
      this.updateExpandInfo();
    }

    updateExpandInfo() {
      if (!this.nodes?.sourceDimensions) return;
      const width = Math.round(this.imageWidth || this.options.naturalWidth || 0);
      const height = Math.round(this.imageHeight || this.options.naturalHeight || 0);
      const target = calculateExpandedDimensions(width, height, this.selectedAspectRatio());
      this.nodes.sourceDimensions.textContent = width && height ? `${width} × ${height} px` : "读取中";
      this.nodes.targetDimensions.textContent = target ? `${target.width} × ${target.height} px` : "读取中";
      if (!target || !width || !height) {
        this.nodes.expandDirection.textContent = "将自动计算新增画布区域";
      } else if (target.width === width && target.height === height) {
        this.nodes.expandDirection.textContent = "当前图片已是该比例，无需扩展";
      } else if (target.width > width && target.height > height) {
        this.nodes.expandDirection.textContent = `左右各扩展约 ${Math.round((target.width - width) / 2)} px，上下各扩展约 ${Math.round((target.height - height) / 2)} px`;
      } else if (target.width > width) {
        this.nodes.expandDirection.textContent = `左右各扩展约 ${Math.round((target.width - width) / 2)} px`;
      } else {
        this.nodes.expandDirection.textContent = `上下各扩展约 ${Math.round((target.height - height) / 2)} px`;
      }
    }

    async loadSourceImage() {
      const image = this.nodes.image;
      const fallback = this.options.fallback?.dataUrl;
      const useFallback = () => {
        if (fallback && image.src !== fallback) {
          image.src = fallback;
          this.usingFallback = true;
          return;
        }
        this.nodes.loading.innerHTML = `<strong>无法读取图片</strong><span>请关闭标注台，在 ChatGPT 中打开大图后重试。</span>`;
        this.nodes.loading.classList.add("error");
      };

      image.addEventListener("load", () => {
        this.nodes.loading.hidden = true;
        this.imageWidth = this.options.naturalWidth || image.naturalWidth;
        this.imageHeight = this.options.naturalHeight || image.naturalHeight;
        if (this.usingFallback) {
          this.imageWidth = image.naturalWidth;
          this.imageHeight = image.naturalHeight;
        }
        this.nodes.status.textContent = `${Math.round(this.imageWidth)} × ${Math.round(this.imageHeight)} px`;
        this.updateExpandInfo();
        this.fitStage();
      });
      image.addEventListener("error", useFallback);
      image.src = this.options.sourceUrl || fallback || "";
    }

    fitStage() {
      if (!this.nodes.image.complete || !this.nodes.image.naturalWidth) return;
      const viewport = this.nodes.viewport.getBoundingClientRect();
      const sourceWidth = this.imageWidth || this.nodes.image.naturalWidth;
      const sourceHeight = this.imageHeight || this.nodes.image.naturalHeight;
      const target = this.mode === "expand"
        ? calculateExpandedDimensions(sourceWidth, sourceHeight, this.selectedAspectRatio())
        : { width: sourceWidth, height: sourceHeight };
      const maxWidth = Math.max(260, viewport.width - 112);
      const maxHeight = Math.max(220, viewport.height - 96);
      const scale = Math.min(maxWidth / target.width, maxHeight / target.height);
      const width = sourceWidth * scale;
      const height = sourceHeight * scale;
      const targetWidth = target.width * scale;
      const targetHeight = target.height * scale;
      this.baseStageSize = { width, height };
      this.nodes.stage.style.width = `${width}px`;
      this.nodes.stage.style.height = `${height}px`;
      this.nodes.stage.style.setProperty("--expand-frame-width", `${targetWidth}px`);
      this.nodes.stage.style.setProperty("--expand-frame-height", `${targetHeight}px`);
      this.nodes.stage.dataset.expandReady = String(this.mode === "expand");
      this.updateStageTransform();
    }

    updateStageTransform() {
      this.nodes.stage.style.transform = `translate3d(${this.pan.x}px, ${this.pan.y}px, 0) scale(${this.zoom})`;
      this.nodes.zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
    }

    setZoom(value) {
      this.zoom = clamp(value, 0.45, 3);
      if (this.zoom <= 1) this.pan = { x: 0, y: 0 };
      this.updateStageTransform();
    }

    onWheel(event) {
      event.preventDefault();
      const oldZoom = this.zoom;
      const nextZoom = clamp(oldZoom * Math.exp(-event.deltaY * .0015), .45, 3);
      if (nextZoom === oldZoom) return;
      const rect = this.nodes.viewport.getBoundingClientRect();
      const cursor = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2
      };
      const ratio = nextZoom / oldZoom;
      this.pan = {
        x: cursor.x - (cursor.x - this.pan.x) * ratio,
        y: cursor.y - (cursor.y - this.pan.y) * ratio
      };
      this.zoom = nextZoom;
      this.updateStageTransform();
    }

    setTool(tool) {
      if ((tool === "mark" || tool === "arrow") && this.intent === "protect") {
        this.intent = "edit";
        this.annotationColor = EDIT_COLOR;
        this.selectedId = null;
        this.syncIntentButtons();
      }
      this.tool = tool;
      this.root.querySelectorAll("[data-tool]").forEach((button) => {
        const active = button.dataset.tool === tool;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      this.nodes.overlay.dataset.tool = tool;
      const names = {
        select: "选择",
        hand: "移动画布",
        region: "区域框",
        lasso: "套索区域",
        mark: "点标记",
        arrow: "箭头",
        brush: "画笔区域",
        eraser: "擦除标注"
      };
      this.root.querySelector(".current-tool").textContent = names[tool] || tool;
    }

    setIntent(intent, updateSelected = true) {
      if (intent !== "edit" && intent !== "protect") return;
      const current = updateSelected ? this.selectedAnnotation() : null;
      if (current && !supportsIntent(current.type) && intent === "protect") {
        this.options.notify("点位和箭头用于说明修改，不能设为保护区。");
        return;
      }
      this.intent = intent;
      if (!updateSelected || !this.selectedId) this.annotationColor = intent === "protect" ? PROTECT_COLOR : EDIT_COLOR;
      const annotation = current;
      if (annotation && supportsIntent(annotation.type) && annotation.intent !== intent) {
        this.pushHistory();
        annotation.intent = intent;
        annotation.color = intent === "protect" ? PROTECT_COLOR : EDIT_COLOR;
        annotation.label = this.nextLabel(labelPrefix(annotation.type, intent));
        this.future = [];
      }
      this.syncIntentButtons();
      this.render();
    }

    syncIntentButtons() {
      const annotation = this.selectedAnnotation();
      this.nodes.intents.forEach((button) => {
        const activeIntent = button.dataset.intentScope === "new" ? this.intent : (annotation?.intent || this.intent);
        const active = button.dataset.intent === activeIntent;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
        button.disabled = button.dataset.intentScope === "new"
          ? this.mode === "expand"
          : Boolean(annotation) && !supportsIntent(annotation.type) && button.dataset.intent === "protect";
      });
    }

    onPointerDown(event) {
      if (this.mode === "expand") return;
      if (event.button !== 0) return;
      const point = this.pointerPoint(event);
      this.nodes.overlay.setPointerCapture(event.pointerId);

      if (this.tool === "select") {
        const target = event.target.closest?.("[data-ann-id]");
        const annotation = this.annotations.find((item) => item.id === target?.dataset.annId);
        if (!annotation) {
          this.select(null);
          return;
        }
        this.select(annotation.id);
        if (annotation.locked) return;
        this.drag = {
          type: event.target.dataset.handle ? "transform-annotation" : "move-annotation",
          handle: event.target.dataset.handle || null,
          start: point,
          current: point,
          original: cloneGeometry(annotation.geometry),
          annotationId: annotation.id,
          started: false
        };
        return;
      }
      if (this.tool === "eraser") {
        const target = event.target.closest?.("[data-ann-id]");
        const annotation = this.annotations.find((item) => item.id === target?.dataset.annId);
        if (annotation) this.deleteAnnotation(annotation.id);
        return;
      }
      if (this.tool === "hand") {
        this.drag = { type: "pan", clientX: event.clientX, clientY: event.clientY, startPan: { ...this.pan } };
        return;
      }
      if (this.tool === "mark") {
        this.commitAnnotation({
          id: uid(),
          type: "mark",
          label: this.nextLabel("Mark"),
          intent: "edit",
          color: this.annotationColor,
          strokeWidth: this.annotationWidth,
          instruction: "",
          geometry: { x: point.x, y: point.y }
        });
        return;
      }
      if (this.tool === "brush" || this.tool === "lasso") {
        this.drag = { type: this.tool, points: [point] };
      } else {
        this.drag = { type: this.tool, start: point, current: point };
      }
      this.renderPreview();
    }

    onPointerMove(event) {
      if (!this.drag) return;
      if (this.drag.type === "pan") {
        this.pan = {
          x: this.drag.startPan.x + event.clientX - this.drag.clientX,
          y: this.drag.startPan.y + event.clientY - this.drag.clientY
        };
        this.updateStageTransform();
        return;
      }
      const point = this.pointerPoint(event);
      if (this.drag.type === "move-annotation" || this.drag.type === "transform-annotation") {
        this.updateAnnotationTransform(point);
        return;
      }
      if (this.drag.type === "brush" || this.drag.type === "lasso") this.drag.points.push(point);
      else this.drag.current = point;
      this.renderPreview();
    }

    onPointerUp(event) {
      if (!this.drag) return;
      const drag = this.drag;
      this.drag = null;
      this.nodes.preview.replaceChildren();
      if (drag.type === "pan") return;
      if (drag.type === "move-annotation" || drag.type === "transform-annotation") {
        if (drag.started) {
          this.future = [];
          this.render();
        }
        return;
      }

      if (drag.type === "region") {
        const rect = normalizeRect(drag.start, drag.current);
        if (rect.w < 16 || rect.h < 16) return;
        this.commitAnnotation({
          id: uid(),
          type: "region",
          label: this.nextLabel(labelPrefix("region", this.intent)),
          intent: this.intent,
          color: this.annotationColor,
          strokeWidth: this.annotationWidth,
          instruction: "",
          geometry: rect
        });
      }
      if (drag.type === "arrow") {
        if (distance(drag.start, drag.current) < 20) return;
        this.commitAnnotation({
          id: uid(),
          type: "arrow",
          label: this.nextLabel("Mark"),
          intent: "edit",
          color: this.annotationColor,
          strokeWidth: this.annotationWidth,
          instruction: "",
          geometry: { x1: drag.start.x, y1: drag.start.y, x2: drag.current.x, y2: drag.current.y }
        });
      }
      if (drag.type === "brush") {
        const points = simplifyPoints(drag.points, 5);
        if (points.length < 3) return;
        this.commitAnnotation({
          id: uid(),
          type: "brush",
          label: this.nextLabel(labelPrefix("brush", this.intent)),
          intent: this.intent,
          color: this.annotationColor,
          strokeWidth: Math.max(this.annotationWidth, 8),
          instruction: "",
          geometry: { points }
        });
      }
      if (drag.type === "lasso") {
        const points = simplifyPoints(drag.points, 8);
        if (points.length < 3 || polygonArea(points) < 120) return;
        this.commitAnnotation({
          id: uid(),
          type: "lasso",
          label: this.nextLabel(labelPrefix("lasso", this.intent)),
          intent: this.intent,
          color: this.annotationColor,
          strokeWidth: this.annotationWidth,
          instruction: "",
          geometry: { points }
        });
      }
    }

    cancelDrag() {
      if (this.drag?.started && this.drag.annotationId) {
        const annotation = this.annotations.find((item) => item.id === this.drag.annotationId);
        if (annotation) annotation.geometry = cloneGeometry(this.drag.original);
        this.history.pop();
        this.render();
      }
      this.drag = null;
      this.nodes.preview.replaceChildren();
    }

    updateAnnotationTransform(point) {
      const drag = this.drag;
      const annotation = this.annotations.find((item) => item.id === drag.annotationId);
      if (!annotation) return;
      if (!drag.started && distance(drag.start, point) < 2) return;
      if (!drag.started) {
        this.pushHistory();
        drag.started = true;
      }
      drag.current = point;
      if (drag.type === "move-annotation") {
        annotation.geometry = translateGeometry(drag.original, annotation.type, point.x - drag.start.x, point.y - drag.start.y);
      } else {
        annotation.geometry = transformGeometry(drag.original, annotation.type, drag.handle, point);
      }
      this.renderOverlay();
      this.renderInspector();
    }

    pointerPoint(event) {
      const rect = this.nodes.overlay.getBoundingClientRect();
      return {
        x: clamp(((event.clientX - rect.left) / rect.width) * 1000, 0, 1000),
        y: clamp(((event.clientY - rect.top) / rect.height) * 1000, 0, 1000)
      };
    }

    commitAnnotation(annotation) {
      this.pushHistory();
      this.annotations.push(annotation);
      this.future = [];
      this.selectedId = annotation.id;
      this.render();
      requestAnimationFrame(() => this.nodes.instruction.focus());
    }

    nextLabel(prefix) {
      const max = this.annotations
        .filter((annotation) => annotation.label.startsWith(prefix))
        .reduce((value, annotation) => Math.max(value, Number(annotation.label.slice(prefix.length)) || 0), 0);
      return `${prefix}${String(max + 1).padStart(2, "0")}`;
    }

    pushHistory() {
      this.history.push(JSON.stringify(this.annotations));
      if (this.history.length > 50) this.history.shift();
    }

    undo() {
      if (!this.history.length) return;
      this.future.push(JSON.stringify(this.annotations));
      this.annotations = JSON.parse(this.history.pop());
      if (!this.annotations.some((item) => item.id === this.selectedId)) this.selectedId = this.annotations.at(-1)?.id || null;
      this.render();
    }

    redo() {
      if (!this.future.length) return;
      this.history.push(JSON.stringify(this.annotations));
      this.annotations = JSON.parse(this.future.pop());
      this.selectedId = this.annotations.at(-1)?.id || null;
      this.render();
    }

    deleteSelected() {
      if (!this.selectedId) return;
      this.deleteAnnotation(this.selectedId);
    }

    deleteAnnotation(id) {
      if (!id) return;
      this.pushHistory();
      const index = this.annotations.findIndex((item) => item.id === id);
      if (index < 0) {
        this.history.pop();
        return;
      }
      this.annotations.splice(index, 1);
      this.future = [];
      this.selectedId = this.annotations[Math.max(0, index - 1)]?.id || null;
      this.render();
    }

    duplicateSelected() {
      const annotation = this.selectedAnnotation();
      if (!annotation) return;
      this.pushHistory();
      const copy = JSON.parse(JSON.stringify(annotation));
      copy.id = uid();
      copy.label = this.nextLabel(labelPrefix(annotation.type, annotation.intent || "edit"));
      copy.geometry = translateGeometry(copy.geometry, copy.type, 28, 28);
      this.annotations.push(copy);
      this.future = [];
      this.selectedId = copy.id;
      this.setTool("select");
      this.render();
    }

    nudgeSelected(dx, dy) {
      const annotation = this.selectedAnnotation();
      if (!annotation) return;
      this.pushHistory();
      annotation.geometry = translateGeometry(annotation.geometry, annotation.type, dx, dy);
      this.future = [];
      this.render();
    }

    setAnnotationColor(color) {
      if (!ANNOTATION_COLORS.some((item) => item.value === color)) return;
      this.annotationColor = color;
      const annotation = this.selectedAnnotation();
      if (annotation && annotation.color !== color) {
        this.pushHistory();
        annotation.color = color;
        this.future = [];
      }
      this.render();
    }

    setAnnotationWidth(width) {
      if (!ANNOTATION_WIDTHS.some((item) => item.value === width)) return;
      this.annotationWidth = width;
      const annotation = this.selectedAnnotation();
      if (annotation && annotation.strokeWidth !== width) {
        this.pushHistory();
        annotation.strokeWidth = width;
        this.future = [];
      }
      this.render();
    }

    select(id) {
      this.selectedId = id;
      const annotation = this.selectedAnnotation();
      if (annotation) {
        this.intent = annotation.intent || "edit";
        this.annotationColor = annotation.color || (this.intent === "protect" ? PROTECT_COLOR : EDIT_COLOR);
        this.syncIntentButtons();
      }
      this.render();
    }

    selectedAnnotation() {
      return this.annotations.find((item) => item.id === this.selectedId) || null;
    }

    restoreDraft() {
      try {
        const draft = JSON.parse(localStorage.getItem(this.draftKey) || "null");
        if (!draft || ![1, 2].includes(draft.version) || !Array.isArray(draft.annotations)) return;
        this.annotations = draft.annotations.filter((annotation) => annotation?.id && annotation?.type && annotation?.geometry);
        this.globalNote = typeof draft.globalNote === "string" ? draft.globalNote : this.globalNote;
        if (draft.version >= 2) {
          this.mode = draft.mode === "expand" ? "expand" : "annotate";
          if (EXPAND_RATIOS.some((ratio) => ratio.id === draft.aspectRatio)) this.aspectRatio = draft.aspectRatio;
        }
        this.selectedId = this.annotations.at(-1)?.id || null;
        this.restoredDraft = this.annotations.length > 0 || this.mode === "expand";
      } catch {
        this.restoredDraft = false;
      }
    }

    saveDraft() {
      try {
        localStorage.setItem(this.draftKey, JSON.stringify({
          version: 2,
          mode: this.mode,
          aspectRatio: this.aspectRatio,
          annotations: this.annotations,
          globalNote: this.globalNote
        }));
      } catch {
        // Draft persistence is optional when site storage is unavailable.
      }
    }

    render() {
      this.renderOverlay();
      this.renderInspector();
      this.renderList();
      this.updateActions();
      this.saveDraft();
    }

    renderOverlay() {
      this.nodes.overlay.replaceChildren(createArrowDefs());
      this.annotations.forEach((annotation) => {
        const group = svg("g", {
          "data-ann-id": annotation.id,
          class: `annotation intent-${annotation.intent || "edit"} ${annotation.id === this.selectedId ? "selected" : ""}`
        });
        group.appendChild(this.annotationShape(annotation));
        group.appendChild(this.annotationLabel(annotation));
        if (annotation.id === this.selectedId) group.appendChild(this.selectionControls(annotation));
        this.nodes.overlay.appendChild(group);
      });
    }

    annotationShape(annotation, preview = false) {
      const className = preview ? "shape preview-shape" : "shape";
      const style = annotationColorStyle(annotation.color || this.annotationColor, annotation.strokeWidth || this.annotationWidth);
      const g = annotation.geometry;
      if (annotation.type === "region") {
        return svg("rect", { x: g.x, y: g.y, width: g.w, height: g.h, rx: 8, class: className, style });
      }
      if (annotation.type === "mark") {
        return svg("g", { class: className, style }, [
          svg("circle", { cx: g.x, cy: g.y, r: 16, class: "mark-ring" }),
          svg("circle", { cx: g.x, cy: g.y, r: 6, class: "mark-core" })
        ]);
      }
      if (annotation.type === "arrow") {
        return svg("line", { x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, class: `${className} arrow-line`, style, "marker-end": "url(#pixelbrief-arrow)" });
      }
      if (annotation.type === "brush") {
        return svg("polyline", { points: g.points.map((point) => `${point.x},${point.y}`).join(" "), class: `${className} brush-line`, style });
      }
      if (annotation.type === "lasso") {
        return svg("polygon", { points: g.points.map((point) => `${point.x},${point.y}`).join(" "), class: `${className} lasso-shape`, style });
      }
      return svg("g");
    }

    annotationLabel(annotation) {
      const anchor = labelAnchor(annotation);
      const width = Math.max(96, annotation.label.length * 17 + 24);
      return svg("g", { class: "annotation-label", transform: `translate(${anchor.x}, ${anchor.y})`, style: annotationColorStyle(annotation.color || ACCENT) }, [
        svg("rect", { x: 0, y: -42, width, height: 38, rx: 9 }),
        svg("text", { x: 14, y: -17 }, [document.createTextNode(annotation.label)])
      ]);
    }

    selectionControls(annotation) {
      const g = annotation.geometry;
      const controls = svg("g", { class: "selection-controls", style: annotationColorStyle(annotation.color || ACCENT, annotation.strokeWidth || this.annotationWidth) });
      if (annotation.type === "region") {
        controls.appendChild(svg("rect", { x: g.x, y: g.y, width: g.w, height: g.h, class: "selection-outline" }));
        [["nw", g.x, g.y], ["ne", g.x + g.w, g.y], ["se", g.x + g.w, g.y + g.h], ["sw", g.x, g.y + g.h]].forEach(([handle, x, y]) => {
          controls.appendChild(svg("circle", { cx: x, cy: y, r: 10, class: "transform-handle", "data-handle": handle }));
        });
      } else if (annotation.type === "arrow") {
        controls.appendChild(svg("circle", { cx: g.x1, cy: g.y1, r: 10, class: "transform-handle", "data-handle": "start" }));
        controls.appendChild(svg("circle", { cx: g.x2, cy: g.y2, r: 10, class: "transform-handle", "data-handle": "end" }));
      } else if (annotation.type === "mark") {
        controls.appendChild(svg("circle", { cx: g.x, cy: g.y, r: 25, class: "selection-outline" }));
      } else if (annotation.type === "brush" || annotation.type === "lasso") {
        const bounds = pointsBounds(g.points);
        controls.appendChild(svg("rect", { x: bounds.x - 8, y: bounds.y - 8, width: bounds.w + 16, height: bounds.h + 16, class: "selection-outline brush-bounds" }));
      }
      return controls;
    }

    renderPreview() {
      this.nodes.preview.replaceChildren(createArrowDefs());
      if (!this.drag || this.drag.type === "pan") return;
      let annotation;
      if (this.drag.type === "region") {
        annotation = { type: "region", color: this.annotationColor, strokeWidth: this.annotationWidth, geometry: normalizeRect(this.drag.start, this.drag.current) };
      } else if (this.drag.type === "arrow") {
        annotation = { type: "arrow", color: this.annotationColor, strokeWidth: this.annotationWidth, geometry: { x1: this.drag.start.x, y1: this.drag.start.y, x2: this.drag.current.x, y2: this.drag.current.y } };
      } else if (this.drag.type === "brush") {
        annotation = { type: "brush", intent: this.intent, color: this.annotationColor, strokeWidth: Math.max(this.annotationWidth, 8), geometry: { points: this.drag.points } };
      } else if (this.drag.type === "lasso") {
        annotation = { type: "lasso", intent: this.intent, color: this.annotationColor, strokeWidth: this.annotationWidth, geometry: { points: this.drag.points } };
      }
      if (annotation) this.nodes.preview.appendChild(this.annotationShape(annotation, true));
    }

    renderInspector() {
      const annotation = this.selectedAnnotation();
      this.nodes.inspectorEmpty.hidden = Boolean(annotation);
      this.nodes.inspectorForm.hidden = !annotation;
      if (!annotation) {
        this.syncIntentButtons();
        return;
      }
      this.nodes.selectedLabel.textContent = annotation.label;
      this.nodes.selectedLabel.style.setProperty("--selected-color", annotation.color || ACCENT);
      this.nodes.selectedLabel.style.setProperty("--selected-text", contrastTextColor(annotation.color || ACCENT));
      this.nodes.instruction.value = annotation.instruction;
      const intent = annotation.intent || "edit";
      this.syncIntentButtons();
      this.nodes.instructionLabel.textContent = intent === "protect" ? "保护说明（可选）" : "修改要求";
      this.nodes.instruction.placeholder = intent === "protect" ? "例如：商品包装、Logo 和文字必须完全不变。" : "例如：把浴缸改成蓝色，其他内容保持不变。";
      this.nodes.instructionHelp.textContent = intent === "protect" ? "保护区无需填写，系统会自动生成锁定指令。" : "请描述结果，不需要重复说明位置。";
      this.nodes.colors.forEach((button) => {
        const active = button.dataset.annotationColor === (annotation.color || ACCENT);
        button.classList.toggle("active", active);
        button.setAttribute("aria-checked", String(active));
      });
      this.nodes.widths.forEach((button) => {
        const active = Number(button.dataset.annotationWidth) === (annotation.strokeWidth || this.annotationWidth);
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      const typeNames = { region: "矩形区域", lasso: "套索区域", mark: "点位标记", arrow: "箭头标记", brush: "画笔区域" };
      this.root.querySelector(".selected-type").textContent = `${intent === "protect" ? "保护区" : "修改区"} / ${typeNames[annotation.type] || annotation.type}`;
      this.root.querySelector(".coordinate-value").textContent = coordinateText(annotation);
    }

    renderList() {
      this.nodes.list.replaceChildren();
      if (this.mode === "expand") {
        const target = calculateExpandedDimensions(
          this.imageWidth || this.options.naturalWidth,
          this.imageHeight || this.options.naturalHeight,
          this.selectedAspectRatio()
        );
        this.nodes.briefTitle.textContent = "扩图任务";
        this.nodes.count.textContent = this.aspectRatio;
        this.nodes.policyLock.textContent = "原图内容全部锁定";
        const summary = document.createElement("div");
        summary.className = "expand-summary";
        summary.innerHTML = `<strong></strong><span></span>`;
        summary.querySelector("strong").textContent = `扩展至 ${this.aspectRatio}`;
        summary.querySelector("span").textContent = target
          ? `原图保持原尺寸并居中放置，只生成新增区域。目标画布 ${target.width} × ${target.height} px。`
          : "原图保持原尺寸并居中放置，只生成新增区域。";
        this.nodes.list.appendChild(summary);
        return;
      }
      this.nodes.briefTitle.textContent = "区域清单";
      this.nodes.count.textContent = String(this.annotations.length);
      this.nodes.policyLock.textContent = "未标注区域默认锁定";
      if (!this.annotations.length) {
        const empty = document.createElement("div");
        empty.className = "list-empty";
        empty.textContent = "在图片上画一个区域，修改清单会自动出现在这里。";
        this.nodes.list.appendChild(empty);
        return;
      }
      this.annotations.forEach((annotation) => {
        const item = document.createElement("button");
        item.type = "button";
        const intent = annotation.intent || "edit";
        const complete = intent === "protect" || annotation.instruction.trim();
        item.className = `brief-item intent-${intent} ${annotation.id === this.selectedId ? "selected" : ""} ${complete ? "complete" : "missing"}`;
        item.innerHTML = `<span class="item-row"><span class="item-label"></span><span class="item-intent"></span></span><span class="item-copy"></span>`;
        const itemLabel = item.querySelector(".item-label");
        itemLabel.textContent = annotation.label;
        itemLabel.style.setProperty("--item-color", annotation.color || ACCENT);
        itemLabel.style.setProperty("--item-text", contrastTextColor(annotation.color || ACCENT));
        item.querySelector(".item-intent").textContent = intent === "protect" ? "保护" : "修改";
        item.querySelector(".item-copy").textContent = annotation.instruction.trim() || (intent === "protect" ? "保持区域内容完全不变" : "待填写修改要求");
        item.addEventListener("click", () => this.select(annotation.id));
        this.nodes.list.appendChild(item);
      });
    }

    updateActions() {
      const hasItems = this.annotations.length > 0;
      const editable = this.annotations.filter((annotation) => (annotation.intent || "edit") === "edit");
      const protectedCount = this.annotations.length - editable.length;
      const missing = editable.filter((annotation) => !annotation.instruction.trim()).length;
      const valid = this.mode === "expand"
        ? EXPAND_RATIOS.some((ratio) => ratio.id === this.aspectRatio)
        : editable.length > 0 && missing === 0;
      this.nodes.apply.disabled = !valid;
      this.nodes.copyPrompt.disabled = !valid;
      this.nodes.copyImage.disabled = this.mode === "expand" || !hasItems;
      this.nodes.deleteButton.disabled = this.mode === "expand" || !this.selectedId;
      this.nodes.duplicateButton.disabled = this.mode === "expand" || !this.selectedId;
      this.nodes.undo.disabled = this.mode === "expand" || !this.history.length;
      this.nodes.redo.disabled = this.mode === "expand" || !this.future.length;
      if (this.mode === "expand") {
        this.root.querySelector(".completion-note").textContent = `目标 ${this.aspectRatio}，只生成新增画布区域`;
        return;
      }
      this.root.querySelector(".completion-note").textContent = !hasItems
        ? "尚未添加标注"
        : missing
          ? `还有 ${missing} 条修改要求未填写`
          : `修改区 ${editable.length} 个，保护区 ${protectedCount} 个`;
    }

    validateAnnotations() {
      if (this.mode === "expand") {
        if (!EXPAND_RATIOS.some((ratio) => ratio.id === this.aspectRatio)) {
          this.options.notify("请先选择目标画幅比例。");
          return false;
        }
        return true;
      }
      const editable = this.annotations.filter((annotation) => (annotation.intent || "edit") === "edit");
      if (!editable.length) {
        this.options.notify("请先添加至少一个修改区。");
        return false;
      }
      const missing = editable.find((annotation) => !annotation.instruction.trim());
      if (missing) {
        this.select(missing.id);
        this.nodes.instruction.focus();
        this.options.notify(`请填写 ${missing.label} 的修改要求。`);
        return false;
      }
      return true;
    }

    buildPrompt() {
      if (this.mode === "expand") return this.buildExpandPrompt();
      const lines = [
        "请仅以本条消息附带的 PixelBrief-target.png 为唯一图像基准完成以下修改，禁止改用对话中的上一张或最近一张图片。如果本条消息未附带该目标原图，请先提示我补充图片，不要开始生成。标注线、编号和坐标仅用于定位，最终图片中不要保留这些标记。",
        LOCKED_REGION_RULE,
        "",
        "坐标使用 0-1000 标准化坐标，原点位于图片左上角："
      ];
      const editable = this.annotations.filter((annotation) => (annotation.intent || "edit") === "edit");
      const protectedItems = this.annotations.filter((annotation) => annotation.intent === "protect");
      lines.push("", "允许修改的区域：");
      editable.forEach((annotation, index) => {
        lines.push(`${index + 1}. ${annotation.label} ${coordinatePrompt(annotation)}：${annotation.instruction.trim()}`);
      });
      if (protectedItems.length) {
        lines.push("", "明确保护的区域（这些区域不得重绘、移动或改变）：");
        protectedItems.forEach((annotation, index) => {
          const note = annotation.instruction.trim() || "保持该区域内全部内容完全不变";
          lines.push(`${index + 1}. ${annotation.label} ${coordinatePrompt(annotation)}：${note}`);
        });
      }
      if (this.globalNote.trim()) lines.push("", `整体要求：${this.globalNote.trim()}`);
      return lines.join("\n");
    }

    buildExpandPrompt() {
      const ratio = this.selectedAspectRatio();
      const sourceWidth = Math.round(this.imageWidth || this.options.naturalWidth || 0);
      const sourceHeight = Math.round(this.imageHeight || this.options.naturalHeight || 0);
      const target = calculateExpandedDimensions(sourceWidth, sourceHeight, ratio);
      const lines = [
        `请仅以本条消息附带的 PixelBrief-target.png 为唯一图像基准，将画布扩展为 ${ratio.id}。禁止改用对话中的上一张或最近一张图片。如果本条消息未附带该目标原图，请先提示我补充图片，不要开始生成。`,
        "",
        "这是严格的扩图任务，不是重绘、改图、裁切或重新构图：",
        "1. 原图的全部像素必须完整保留。把原图作为不可编辑的完整图层，保持原尺寸并居中放置在新画布中。",
        "2. 禁止裁切、缩放、旋转、移动、拉伸、变形、重绘、锐化、调色或覆盖原图的任何部分。",
        "3. 原图内部的构图、人物、商品、文字、Logo、位置、比例、表情、动作、光线、阴影、色彩、材质、清晰度和整体风格必须完全不变。",
        "4. 只允许生成目标画幅相对于原图新增的画布区域，并自然延续原图背景的空间、透视、光线、纹理和风格。",
        "5. 禁止在新增区域复制、增加、删除或移动主体、商品、人物、文字、Logo及任何核心元素。",
        `6. 输出画幅比例必须严格为 ${ratio.id}。如果原图已经是 ${ratio.id}，不要修改图片，直接告知我当前画幅已经符合要求。`
      ];
      if (sourceWidth && sourceHeight && target) {
        lines.push("", `原图尺寸：${sourceWidth} × ${sourceHeight} px。目标画布尺寸：${target.width} × ${target.height} px。原图必须位于目标画布正中央。`);
      }
      return lines.join("\n");
    }

    async copyAnnotatedImage() {
      if (!this.annotations.length) return;
      this.nodes.copyImage.disabled = true;
      this.nodes.copyImage.textContent = "正在生成";
      try {
        const blob = await this.buildAnnotatedBlob();
        if (navigator.clipboard?.write && window.ClipboardItem) {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          this.options.notify("标注参考图已复制，可以直接粘贴到对话中。");
        } else {
          downloadBlob(blob, "pixelbrief-reference.png");
          this.options.notify("浏览器不支持复制图片，已下载标注参考图。");
        }
      } catch (error) {
        console.warn("PixelBrief export failed", error);
        this.options.notify("生成标注图失败。请先在 ChatGPT 中打开大图，再重新标注。");
      } finally {
        this.nodes.copyImage.textContent = "复制标注图";
        this.updateActions();
      }
    }

    async buildAnnotatedBlob() {
      const source = await this.loadExportSource();

      const maxEdge = 2400;
      const scale = Math.min(1, maxEdge / Math.max(source.naturalWidth, source.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      drawAnnotations(context, this.annotations, canvas.width, canvas.height);
      return canvasToBlob(canvas);
    }

    async buildSourceBlob() {
      const source = await this.loadExportSource();
      const maxEdge = 2400;
      const scale = Math.min(1, maxEdge / Math.max(source.naturalWidth, source.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      return canvasToBlob(canvas);
    }

    async loadExportSource() {
      try {
        return await loadImage(this.options.sourceUrl, true);
      } catch {
        if (!this.options.fallback?.dataUrl) throw new Error("No export source");
        return loadImage(this.options.fallback.dataUrl);
      }
    }

    close() {
      if (!this.host?.isConnected) return;
      document.removeEventListener("keydown", this.keyHandler, true);
      this.resizeObserver?.disconnect();
      this.host.remove();
      document.documentElement.style.overflow = this.previousOverflow || "";
      this.options.onClose();
    }
  }

  function editorTemplate() {
    return `
      <main class="editor-shell" role="dialog" aria-modal="true" aria-label="PixelBrief 图片标注台">
        <header class="topbar">
          <div class="brand-block">
            <div class="brand-mark" aria-hidden="true"><span></span></div>
            <div><strong>PixelBrief</strong><span>图片修改标注台</span></div>
          </div>
          <div class="top-status">
            <span class="current-tool">区域框</span>
            <span class="status-separator"></span>
            <span class="image-status">读取图片中</span>
          </div>
          <div class="top-actions">
            <div class="ui-size-controls" role="group" aria-label="界面大小">
              <button data-action="ui-smaller" type="button" title="缩小界面" aria-label="缩小界面">A−</button>
              <span class="ui-size-label" aria-live="polite">100%</span>
              <button data-action="ui-larger" type="button" title="放大界面" aria-label="放大界面">A+</button>
            </div>
            <button class="icon-button" data-action="undo" type="button" title="撤销 Ctrl+Z" aria-label="撤销">↶</button>
            <button class="icon-button" data-action="redo" type="button" title="重做 Ctrl+Shift+Z" aria-label="重做">↷</button>
            <button class="close-button" data-action="close" type="button" aria-label="关闭标注台">关闭</button>
          </div>
        </header>

        <section class="workspace">
          <nav class="toolrail" aria-label="标注工具">
            ${toolButton("select", "V", "选择", "选择或删除标注")}
            ${toolButton("hand", "H", "移动", "拖动画布")}
            <div class="intent-rail" role="group" aria-label="区域属性">
              <button data-intent="edit" data-intent-scope="new" type="button" aria-pressed="true" title="修改区：允许 AI 修改">改</button>
              <button data-intent="protect" data-intent-scope="new" type="button" aria-pressed="false" title="保护区：禁止 AI 修改">锁</button>
            </div>
            <span class="tool-divider"></span>
            ${toolButton("region", "R", "矩形", "矩形区域")}
            ${toolButton("lasso", "L", "套索", "自由套索区域")}
            ${toolButton("brush", "B", "画笔", "自由画笔区域")}
            ${toolButton("eraser", "E", "擦除", "点击擦除标注")}
            <span class="tool-divider"></span>
            ${toolButton("mark", "M", "点位", "点位标记")}
            ${toolButton("arrow", "A", "箭头", "箭头标记")}
          </nav>

          <div class="canvas-area">
            <div class="loading-state"><span class="loading-bar"></span><strong>正在读取图片</strong><span>画布准备完成后即可开始标注</span></div>
            <div class="image-stage">
              <img class="source-image" alt="待标注图片" draggable="false" data-pixelbrief-ignore="true" />
              <svg class="annotation-layer" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="图片标注层"></svg>
              <svg class="preview-layer" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"></svg>
            </div>
            <div class="zoom-controls" aria-label="缩放控制">
              <button data-action="zoom-out" type="button" aria-label="缩小">−</button>
              <span class="zoom-label">100%</span>
              <button data-action="zoom-in" type="button" aria-label="放大">+</button>
              <button class="fit-button" data-action="zoom-fit" type="button">适应</button>
            </div>
          </div>

          <aside class="inspector">
            <div class="inspector-heading">
              <div class="editor-mode-tabs" role="tablist" aria-label="编辑模式">
                <button data-editor-mode="annotate" type="button" role="tab" aria-selected="true">局部标注</button>
                <button data-editor-mode="expand" type="button" role="tab" aria-selected="false">扩展画幅</button>
              </div>
              <small class="mode-hint"><span class="annotate-hint">框选需要修改或保护的区域</span><span class="expand-hint">锁定原图，只生成新增画布区域</span></small>
            </div>
            <div class="inspector-empty">
              <div class="empty-symbol"><span></span></div>
              <strong>选择一个标注</strong>
              <p>使用左侧工具在图片上框选区域，或点击已有标注。</p>
            </div>
            <div class="inspector-form" hidden>
              <div class="selected-meta">
                <strong class="selected-label"></strong>
                <span class="selected-type"></span>
              </div>
              <div class="intent-field">
                <span class="field-label">区域属性</span>
                <div class="intent-options" role="group" aria-label="区域属性">
                  <button data-intent="edit" type="button" aria-pressed="false"><strong>修改区</strong><span>允许改变</span></button>
                  <button data-intent="protect" type="button" aria-pressed="false"><strong>保护区</strong><span>禁止改变</span></button>
                </div>
              </div>
              <div class="color-field">
                <span class="field-label">标注颜色</span>
                <div class="color-palette" role="radiogroup" aria-label="标注颜色">
                  ${ANNOTATION_COLORS.map((color) => `<button class="color-swatch" data-annotation-color="${color.value}" type="button" role="radio" aria-checked="false" aria-label="${color.name}" title="${color.name}" style="--swatch:${color.value}"></button>`).join("")}
                </div>
              </div>
              <div class="width-field">
                <span class="field-label">线条粗细</span>
                <div class="width-options" role="group" aria-label="线条粗细">
                  ${ANNOTATION_WIDTHS.map((width) => `<button class="width-button" data-annotation-width="${width.value}" type="button" aria-pressed="false">${width.name}</button>`).join("")}
                </div>
              </div>
              <label class="field-label instruction-label" for="pixelbrief-instruction">修改要求</label>
              <textarea id="pixelbrief-instruction" class="instruction-input" rows="7" placeholder="例如：把浴缸改成蓝色，其他内容保持不变。"></textarea>
              <span class="field-help instruction-help">请描述结果，不需要重复说明位置。</span>
              <div class="coordinate-card">
                <span>标准化坐标</span>
                <code class="coordinate-value"></code>
              </div>
              <div class="object-actions">
                <button class="duplicate-button" data-action="duplicate" type="button">复制标注</button>
                <button class="delete-button" data-action="delete" type="button">删除标注</button>
              </div>
            </div>
            <div class="expand-panel">
              <div class="expand-section-head">
                <strong>目标画幅</strong>
                <span>选择扩图后的宽高比例</span>
              </div>
              <div class="ratio-grid" role="radiogroup" aria-label="目标画幅比例">
                ${EXPAND_RATIOS.map((ratio) => `
                  <button class="ratio-button" data-aspect-ratio="${ratio.id}" type="button" role="radio" aria-checked="false">
                    <span class="ratio-shape-wrap" aria-hidden="true"><span class="ratio-shape" style="--ratio-width:${ratio.width};--ratio-height:${ratio.height}"></span></span>
                    <strong>${ratio.id}</strong>
                  </button>
                `).join("")}
              </div>
              <div class="dimension-card">
                <div><span>原图</span><strong class="source-dimensions">读取中</strong></div>
                <div><span>目标</span><strong class="target-dimensions">读取中</strong></div>
                <p class="expand-direction">将自动计算新增画布区域</p>
              </div>
              <div class="content-lock-card">
                <span class="lock-indicator" aria-hidden="true">锁</span>
                <div><strong>原图内容完全锁定</strong><p>不裁切、不缩放、不移动、不重绘。原图居中，只扩展画布之外的区域。</p></div>
              </div>
            </div>
          </aside>
        </section>

        <footer class="briefbar">
          <div class="brief-head">
            <div><strong><span class="brief-title-text">区域清单</span> <span class="annotation-count">0</span></strong><span class="policy-lock">未标注区域默认锁定</span><span class="completion-note">尚未添加标注</span></div>
            <label class="global-note-wrap">
              <span>整体要求</span>
              <input class="global-note" type="text" aria-label="整体要求" />
            </label>
          </div>
          <div class="brief-body">
            <div class="annotation-list"></div>
            <div class="brief-actions">
              <button class="secondary-button" data-action="copy-image" type="button">复制标注图</button>
              <button class="secondary-button" data-action="copy-prompt" type="button">复制指令</button>
              <button class="primary-button" data-action="apply" type="button">附带所选原图并回填</button>
            </div>
          </div>
        </footer>
      </main>
    `;
  }

  function toolButton(tool, shortcut, label, title) {
    return `<button class="tool-button" data-tool="${tool}" type="button" title="${title} (${shortcut})" aria-label="${title}" aria-pressed="false"><span class="tool-glyph glyph-${tool}">${shortcut}</span><span>${label}</span></button>`;
  }

  function editorStyles() {
    return `
      :host {
        color-scheme: dark;
        --bg: #171918;
        --panel: #1d201f;
        --panel-2: #242826;
        --line: rgba(232, 244, 238, .11);
        --line-strong: rgba(232, 244, 238, .19);
        --text: #edf4f0;
        --muted: #9ca7a2;
        --faint: #747d79;
        --accent: ${ACCENT};
        --accent-dark: ${ACCENT_DARK};
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      }
      * { box-sizing: border-box; }
      button, input, textarea { font: inherit; }
      button { color: inherit; }
      button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
      button:disabled { opacity: .35; cursor: not-allowed; transform: none !important; }
      .editor-shell {
        position: fixed;
        inset: 0;
        display: grid;
        grid-template-rows: 62px minmax(0, 1fr) 184px;
        min-width: 840px;
        min-height: 620px;
        overflow: hidden;
        background: var(--bg);
        color: var(--text);
      }
      .topbar {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        padding: 0 18px 0 16px;
        border-bottom: 1px solid var(--line);
        background: rgba(29, 32, 31, .96);
      }
      .brand-block { display: flex; align-items: center; gap: 11px; min-width: 0; }
      .brand-block > div:last-child { display: flex; flex-direction: column; gap: 2px; }
      .brand-block strong { font-size: 14px; letter-spacing: -.01em; }
      .brand-block span { color: var(--muted); font-size: 11px; }
      .brand-mark { width: 30px; height: 30px; border: 1px solid var(--line-strong); border-radius: 9px; display: grid; place-items: center; background: #252927; }
      .brand-mark span { width: 13px; height: 13px; border: 1.5px solid var(--accent); border-radius: 3px; position: relative; }
      .brand-mark span::after { content: ""; position: absolute; right: -3px; bottom: -3px; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); }
      .top-status { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 12px; }
      .current-tool { color: var(--text); font-weight: 600; }
      .status-separator { width: 1px; height: 12px; background: var(--line-strong); }
      .top-actions { justify-self: end; display: flex; gap: 7px; align-items: center; }
      .icon-button, .close-button, .zoom-controls button, .ui-size-controls button {
        border: 1px solid var(--line);
        background: #252927;
        border-radius: 9px;
        cursor: pointer;
        transition: background .15s ease, transform .15s ease, border-color .15s ease;
      }
      .icon-button:hover, .close-button:hover, .zoom-controls button:hover, .ui-size-controls button:hover { background: #303532; border-color: var(--line-strong); }
      .icon-button:active, .close-button:active, .zoom-controls button:active, .ui-size-controls button:active { transform: scale(.97); }
      .icon-button { width: 34px; height: 34px; font-size: 20px; line-height: 1; }
      .close-button { height: 34px; padding: 0 13px; font-size: 12px; font-weight: 600; }
      .ui-size-controls { height: 34px; padding: 3px; display: grid; grid-template-columns: 32px 42px 32px; align-items: center; border: 1px solid var(--line); border-radius: 10px; background: #1a1d1b; }
      .ui-size-controls button { width: 28px; height: 26px; padding: 0; border-color: transparent; border-radius: 7px; font-size: 10px; font-weight: 700; }
      .ui-size-label { text-align: center; color: var(--muted); font: 650 10px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .workspace { display: grid; grid-template-columns: 84px minmax(0, 1fr) 292px; min-height: 0; }
      .toolrail { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px; border-right: 1px solid var(--line); background: var(--panel); overflow-y: auto; scrollbar-width: none; }
      .toolrail::-webkit-scrollbar { display: none; }
      .tool-button { flex: 0 0 auto; width: 64px; height: 46px; padding: 4px; border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--muted); cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font-size: 11px; font-weight: 600; transition: background .15s ease, border-color .15s ease, color .15s ease, transform .15s ease; }
      .tool-button:hover { color: var(--text); background: #282c2a; }
      .tool-button:active { transform: scale(.97); }
      .tool-button.active { color: var(--accent); border-color: rgba(143, 229, 192, .3); background: var(--accent-dark); }
      .tool-glyph { width: 22px; height: 22px; display: grid; place-items: center; border: 1.5px solid currentColor; border-radius: 6px; font: 700 10px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .glyph-mark { border-radius: 50%; }
      .glyph-arrow { transform: rotate(-18deg); }
      .glyph-brush { border-radius: 8px 3px 8px 3px; }
      .glyph-lasso { border-radius: 48% 38% 54% 34%; }
      .glyph-eraser { border-radius: 3px 8px 3px 8px; transform: rotate(-12deg); }
      .tool-divider { flex: 0 0 auto; width: 32px; height: 1px; margin: 2px 0; background: var(--line); }
      .intent-rail { flex: 0 0 auto; width: 64px; padding: 3px; display: grid; grid-template-columns: 1fr 1fr; gap: 3px; border: 1px solid var(--line); border-radius: 10px; background: #171a18; }
      .intent-rail button { height: 27px; padding: 0; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--muted); cursor: pointer; font-size: 10px; font-weight: 700; }
      .intent-rail button[data-intent='edit'].active { border-color: rgba(255, 77, 79, .48); background: rgba(255, 77, 79, .16); color: #ff9b9c; }
      .intent-rail button[data-intent='protect'].active { border-color: rgba(38, 132, 255, .52); background: rgba(38, 132, 255, .18); color: #91c2ff; }
      .canvas-area { position: relative; min-width: 0; min-height: 0; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #363a38; }
      .canvas-area::after { content: ""; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 90px rgba(14, 16, 15, .32); }
      .image-stage { position: relative; flex: none; transform-origin: center; isolation: isolate; will-change: transform; }
      .image-stage::before {
        content: "";
        position: absolute;
        left: 50%;
        top: 50%;
        z-index: 0;
        display: none;
        width: var(--expand-frame-width, 100%);
        height: var(--expand-frame-height, 100%);
        border: 2px solid rgba(143, 229, 192, .72);
        background: #292d2b;
        box-shadow: 0 22px 70px rgba(8, 10, 9, .42), inset 0 0 0 1px rgba(255, 255, 255, .05);
        transform: translate(-50%, -50%);
      }
      .image-stage[data-expand-ready='true']::before { display: block; }
      .source-image { position: relative; z-index: 1; display: block; width: 100%; height: 100%; object-fit: fill; user-select: none; -webkit-user-drag: none; box-shadow: 0 14px 42px rgba(8, 10, 9, .35); }
      .annotation-layer, .preview-layer { position: absolute; inset: 0; z-index: 2; width: 100%; height: 100%; overflow: visible; }
      .preview-layer { pointer-events: none; }
      .annotation-layer[data-tool='hand'] { cursor: grab; }
      .annotation-layer[data-tool='hand']:active { cursor: grabbing; }
      .annotation-layer[data-tool='region'], .annotation-layer[data-tool='lasso'], .annotation-layer[data-tool='arrow'] { cursor: crosshair; }
      .annotation-layer[data-tool='mark'] { cursor: cell; }
      .annotation-layer[data-tool='brush'] { cursor: crosshair; }
      .annotation-layer[data-tool='eraser'] { cursor: not-allowed; }
      .annotation-layer[data-tool='select'] { cursor: default; }
      .shape { fill: var(--annotation-fill, rgba(143, 229, 192, .1)); stroke: var(--annotation-color, var(--accent)); stroke-width: var(--annotation-width, 5); vector-effect: non-scaling-stroke; pointer-events: all; }
      .selected .shape { fill: var(--annotation-selected-fill, rgba(143, 229, 192, .18)); filter: drop-shadow(0 0 3px rgba(255, 255, 255, .72)) drop-shadow(0 1px 2px rgba(0, 0, 0, .75)); }
      .mark-ring { fill: var(--annotation-fill, rgba(143, 229, 192, .1)); stroke: var(--annotation-color, var(--accent)); stroke-width: var(--annotation-width, 5); vector-effect: non-scaling-stroke; }
      .mark-core { fill: var(--annotation-color, var(--accent)); stroke: var(--annotation-contrast, #19342d); stroke-width: 2; vector-effect: non-scaling-stroke; }
      .arrow-line, .brush-line { fill: none; stroke-linecap: round; stroke-linejoin: round; }
      .arrow-line, .brush-line { stroke-width: var(--annotation-width, 5); }
      .brush-line { opacity: .92; }
      .lasso-shape { stroke-linejoin: round; }
      .annotation.intent-protect .shape { stroke-dasharray: 12 8; }
      .annotation.intent-protect .brush-line { stroke-dasharray: 5 8; }
      .annotation.intent-protect .annotation-label rect { stroke-dasharray: 5 3; }
      .preview-shape { fill: var(--annotation-fill, rgba(143, 229, 192, .08)); stroke: var(--annotation-color, var(--accent)); stroke-width: 3; stroke-dasharray: 8 7; vector-effect: non-scaling-stroke; }
      .annotation-label { pointer-events: none; }
      .annotation-label rect { fill: var(--annotation-color, var(--accent)); stroke: var(--annotation-contrast, transparent); stroke-width: 1; vector-effect: non-scaling-stroke; }
      .annotation-label text { fill: var(--annotation-text, #13231e); font: 700 22px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      .selection-outline { fill: none; stroke: #f8fafc; stroke-width: 1.5; stroke-dasharray: 7 5; vector-effect: non-scaling-stroke; pointer-events: none; }
      .transform-handle { fill: #f8fafc; stroke: var(--annotation-color, var(--accent)); stroke-width: 3; vector-effect: non-scaling-stroke; pointer-events: all; cursor: nwse-resize; }
      .transform-handle[data-handle='ne'], .transform-handle[data-handle='sw'] { cursor: nesw-resize; }
      .transform-handle[data-handle='start'], .transform-handle[data-handle='end'] { cursor: move; }
      .annotation-layer[data-tool='select'] .annotation { cursor: move; }
      .loading-state { position: absolute; z-index: 5; width: 270px; min-height: 126px; padding: 24px; display: flex; flex-direction: column; align-items: flex-start; gap: 7px; border: 1px solid var(--line-strong); border-radius: 14px; background: rgba(29, 32, 31, .94); box-shadow: 0 18px 45px rgba(8, 10, 9, .28); }
      .loading-state[hidden] { display: none; }
      .loading-state strong { font-size: 13px; }
      .loading-state > span:last-child { color: var(--muted); font-size: 11px; line-height: 1.5; }
      .loading-bar { width: 100%; height: 3px; margin-bottom: 7px; border-radius: 4px; background: var(--accent); animation: loading 1.3s ease-in-out infinite alternate; transform-origin: left; }
      .loading-state.error .loading-bar { display: none; }
      @keyframes loading { from { transform: scaleX(.45); } to { transform: scaleX(1); } }
      .zoom-controls { position: absolute; left: 18px; bottom: 17px; z-index: 4; display: flex; align-items: center; gap: 5px; padding: 6px; border: 1px solid var(--line-strong); border-radius: 13px; background: rgba(29, 32, 31, .92); box-shadow: 0 12px 30px rgba(8, 10, 9, .22); backdrop-filter: blur(12px); }
      .zoom-controls button { width: 30px; height: 30px; border-radius: 8px; font-weight: 600; }
      .zoom-controls .fit-button { width: auto; padding: 0 9px; font-size: 11px; }
      .zoom-label { min-width: 47px; text-align: center; color: var(--muted); font: 600 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .inspector { min-width: 0; border-left: 1px solid var(--line); background: var(--panel); overflow: auto; }
      .inspector-heading { min-height: 66px; padding: 15px 17px 13px; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 4px; }
      .inspector-heading small { color: var(--muted); font-size: 10px; }
      .editor-mode-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 3px; border: 1px solid var(--line); border-radius: 10px; background: #171a18; }
      .editor-mode-tabs button { min-width: 0; min-height: 30px; padding: 0 8px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--muted); cursor: pointer; font-size: 11px; font-weight: 650; }
      .editor-mode-tabs button:hover { color: var(--text); background: #242826; }
      .editor-mode-tabs button.active { border-color: rgba(143, 229, 192, .34); background: var(--accent-dark); color: var(--accent); }
      .mode-hint { min-height: 15px; padding-top: 2px; }
      .expand-hint { display: none; }
      .inspector-empty { padding: 54px 25px; text-align: center; }
      .inspector-empty[hidden], .inspector-form[hidden] { display: none; }
      .empty-symbol { width: 52px; height: 52px; margin: 0 auto 15px; border: 1px solid var(--line-strong); border-radius: 14px; display: grid; place-items: center; background: #232725; }
      .empty-symbol span { width: 22px; height: 17px; border: 1.5px dashed var(--muted); border-radius: 4px; }
      .inspector-empty strong { font-size: 13px; }
      .inspector-empty p { margin: 8px 0 0; color: var(--muted); font-size: 11px; line-height: 1.55; }
      .inspector-form { padding: 16px; }
      .selected-meta { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; }
      .selected-label { padding: 6px 9px; border: 1px solid color-mix(in srgb, var(--selected-color, var(--accent)) 72%, white); border-radius: 8px; color: var(--selected-text, #13231e); background: var(--selected-color, var(--accent)); font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .selected-type { color: var(--muted); font-size: 10px; }
      .field-label { display: block; margin-bottom: 7px; font-size: 11px; font-weight: 650; }
      .intent-field { margin-bottom: 16px; }
      .intent-options { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
      .intent-options button { min-width: 0; height: 48px; padding: 7px 9px; border: 1px solid var(--line); border-radius: 10px; background: #242826; color: var(--muted); cursor: pointer; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 3px; }
      .intent-options button strong { font-size: 11px; color: #dbe4df; }
      .intent-options button span { font-size: 9px; }
      .intent-options button[data-intent='edit'].active { border-color: rgba(255, 77, 79, .48); background: rgba(255, 77, 79, .12); }
      .intent-options button[data-intent='edit'].active strong, .intent-options button[data-intent='edit'].active span { color: #ff9b9c; }
      .intent-options button[data-intent='protect'].active { border-color: rgba(38, 132, 255, .52); background: rgba(38, 132, 255, .14); }
      .intent-options button[data-intent='protect'].active strong, .intent-options button[data-intent='protect'].active span { color: #91c2ff; }
      .color-field { margin-bottom: 16px; }
      .color-palette { display: grid; grid-template-columns: repeat(6, 30px); gap: 8px; }
      .color-swatch { position: relative; width: 30px; height: 30px; padding: 0; border: 1px solid rgba(255, 255, 255, .24); border-radius: 9px; background: var(--swatch); cursor: pointer; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .22); }
      .color-swatch:hover { transform: translateY(-1px); }
      .color-swatch.active { border-color: #f5faf7; box-shadow: 0 0 0 2px #171a18, 0 0 0 4px #f5faf7, inset 0 0 0 1px rgba(0, 0, 0, .22); }
      .color-swatch:active { transform: scale(.95); }
      .width-field { margin-bottom: 16px; }
      .width-options { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
      .width-button { height: 30px; padding: 0; border: 1px solid var(--line); border-radius: 8px; background: #242826; color: var(--muted); cursor: pointer; font-size: 10px; }
      .width-button:hover { color: var(--text); border-color: var(--line-strong); }
      .width-button.active { color: var(--accent); border-color: rgba(143, 229, 192, .5); background: var(--accent-dark); }
      .instruction-input { width: 100%; resize: vertical; min-height: 124px; padding: 11px 12px; border: 1px solid var(--line-strong); border-radius: 10px; background: #171a18; color: var(--text); font-size: 12px; line-height: 1.6; }
      .instruction-input::placeholder { color: #737d78; }
      .instruction-input:focus { border-color: rgba(143, 229, 192, .55); }
      .field-help { display: block; margin-top: 6px; color: var(--faint); font-size: 9px; line-height: 1.45; }
      .coordinate-card { margin-top: 16px; padding: 11px; border: 1px solid var(--line); border-radius: 10px; background: #222624; display: flex; flex-direction: column; gap: 6px; }
      .coordinate-card span { color: var(--muted); font-size: 9px; }
      .coordinate-card code { color: #b8c4be; font: 500 10px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
      .object-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 16px; }
      .duplicate-button, .delete-button { width: 100%; height: 36px; border-radius: 9px; font-size: 11px; cursor: pointer; }
      .duplicate-button { border: 1px solid var(--line-strong); background: #242826; color: #dbe4df; }
      .duplicate-button:hover { background: #303532; }
      .delete-button { border: 1px solid rgba(232, 145, 145, .25); background: rgba(95, 42, 42, .18); color: #efb2b2; }
      .delete-button:hover { background: rgba(95, 42, 42, .3); }
      .expand-panel { display: none; padding: 17px; }
      .expand-section-head { display: flex; flex-direction: column; gap: 4px; margin-bottom: 13px; }
      .expand-section-head strong { font-size: 13px; }
      .expand-section-head span { color: var(--muted); font-size: 10px; }
      .ratio-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
      .ratio-button {
        min-width: 0;
        min-height: 68px;
        padding: 8px 5px 7px;
        border: 1px solid var(--line);
        border-radius: 10px;
        background: #242826;
        color: #d8e1dc;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 7px;
      }
      .ratio-button:hover { border-color: var(--line-strong); background: #2c312e; }
      .ratio-button.active { border-color: rgba(143, 229, 192, .58); background: var(--accent-dark); color: var(--accent); box-shadow: inset 0 0 0 1px rgba(143, 229, 192, .12); }
      .ratio-button strong { font: 700 10px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .ratio-shape-wrap { width: 38px; height: 28px; display: grid; place-items: center; }
      .ratio-shape {
        width: min(36px, calc(26px * var(--ratio-width) / var(--ratio-height)));
        height: min(26px, calc(36px * var(--ratio-height) / var(--ratio-width)));
        border: 1.5px solid currentColor;
        border-radius: 3px;
        background: rgba(216, 225, 220, .06);
      }
      .dimension-card { margin-top: 14px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: #222624; display: grid; gap: 9px; }
      .dimension-card > div { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .dimension-card span { color: var(--muted); font-size: 10px; }
      .dimension-card strong { color: #dbe4df; font: 650 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .dimension-card p { margin: 2px 0 0; padding-top: 9px; border-top: 1px solid var(--line); color: var(--accent); font-size: 10px; line-height: 1.45; }
      .content-lock-card { margin-top: 12px; padding: 12px; border: 1px solid rgba(38, 132, 255, .3); border-radius: 10px; background: rgba(38, 132, 255, .09); display: flex; align-items: flex-start; gap: 10px; }
      .lock-indicator { flex: 0 0 auto; width: 28px; height: 28px; border: 1px solid rgba(145, 194, 255, .45); border-radius: 8px; display: grid; place-items: center; color: #a9ceff; background: rgba(38, 132, 255, .13); font-size: 10px; font-weight: 750; }
      .content-lock-card strong { display: block; color: #c5dcfa; font-size: 11px; }
      .content-lock-card p { margin: 5px 0 0; color: #91a6c0; font-size: 9px; line-height: 1.55; }
      .editor-shell[data-editor-mode='expand'] .expand-panel { display: block; }
      .editor-shell[data-editor-mode='expand'] .inspector-empty,
      .editor-shell[data-editor-mode='expand'] .inspector-form { display: none; }
      .editor-shell[data-editor-mode='expand'] .annotate-hint { display: none; }
      .editor-shell[data-editor-mode='expand'] .expand-hint { display: inline; }
      .editor-shell[data-editor-mode='expand'] .toolrail { opacity: .42; pointer-events: none; }
      .editor-shell[data-editor-mode='expand'] .annotation-layer,
      .editor-shell[data-editor-mode='expand'] .preview-layer { visibility: hidden; pointer-events: none; }
      .briefbar { min-width: 0; padding: 12px 16px 14px; border-top: 1px solid var(--line); background: #181b1a; }
      .brief-head { height: 38px; display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
      .brief-head > div { display: flex; align-items: baseline; gap: 10px; }
      .brief-head strong { font-size: 12px; }
      .annotation-count { display: inline-grid; min-width: 20px; height: 20px; margin-left: 4px; place-items: center; border-radius: 6px; color: var(--accent); background: var(--accent-dark); font-size: 10px; }
      .completion-note { color: var(--muted); font-size: 10px; }
      .policy-lock { height: 20px; padding: 0 7px; border: 1px solid rgba(38, 132, 255, .3); border-radius: 6px; display: inline-flex; align-items: center; color: #91c2ff; background: rgba(38, 132, 255, .1); font-size: 9px; }
      .global-note-wrap { flex: 1; max-width: 560px; display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 10px; }
      .global-note { flex: 1; height: 28px; padding: 0 9px; border: 1px solid var(--line); border-radius: 8px; background: #222624; color: var(--text); font-size: 10px; }
      .brief-body { height: 116px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 15px; }
      .annotation-list { min-width: 0; display: flex; gap: 8px; overflow-x: auto; padding-bottom: 5px; align-items: stretch; scrollbar-color: #4c5551 transparent; scrollbar-width: thin; }
      .list-empty { width: 100%; min-width: 280px; display: grid; place-items: center; border: 1px dashed var(--line-strong); border-radius: 12px; color: var(--muted); font-size: 11px; }
      .expand-summary { width: 100%; min-width: 280px; padding: 18px; border: 1px solid rgba(143, 229, 192, .24); border-radius: 12px; background: #202522; display: flex; flex-direction: column; justify-content: center; gap: 7px; }
      .expand-summary strong { color: var(--accent); font-size: 13px; }
      .expand-summary span { color: #b5c0ba; font-size: 10px; line-height: 1.5; }
      .brief-item { flex: 0 0 224px; min-width: 0; padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: #222624; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 9px; transition: border-color .15s ease, background .15s ease, transform .15s ease; }
      .brief-item:hover { background: #292e2b; transform: translateY(-1px); }
      .brief-item.selected { border-color: rgba(143, 229, 192, .45); background: var(--accent-dark); }
      .brief-item.intent-edit.selected { border-color: rgba(255, 77, 79, .52); background: rgba(91, 30, 32, .24); }
      .brief-item.intent-protect.selected { border-color: rgba(38, 132, 255, .55); background: rgba(24, 61, 108, .26); }
      .item-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .item-label { align-self: flex-start; padding: 5px 7px; border: 1px solid color-mix(in srgb, var(--item-color, var(--accent)) 70%, white); border-radius: 6px; color: var(--item-text, #13231e); background: var(--item-color, var(--accent)); font: 700 9px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
      .item-intent { color: var(--muted); font-size: 9px; }
      .brief-item.intent-edit .item-intent { color: #ff9b9c; }
      .brief-item.intent-protect .item-intent { color: #91c2ff; }
      .item-copy { color: #c7d0cc; font-size: 10px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      .brief-item.missing .item-copy { color: #c7a56f; }
      .brief-actions { width: 364px; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 40px 1fr; gap: 8px; }
      .secondary-button, .primary-button { border-radius: 10px; font-size: 11px; font-weight: 650; cursor: pointer; transition: transform .15s ease, background .15s ease, border-color .15s ease; }
      .secondary-button { border: 1px solid var(--line-strong); background: #242826; color: #dbe4df; }
      .secondary-button:hover { background: #303532; }
      .primary-button { grid-column: 1 / -1; border: 1px solid var(--accent); background: var(--accent); color: #10231d; font-size: 13px; }
      .primary-button:hover { background: #a4edcf; }
      .secondary-button:active, .primary-button:active { transform: scale(.985); }
      .editor-shell[data-editor-mode='expand'] .global-note-wrap { display: none; }
      .editor-shell[data-editor-mode='expand'] [data-action='copy-image'] { display: none; }
      .editor-shell[data-editor-mode='expand'] [data-action='copy-prompt'] { grid-column: 1 / -1; }
      .editor-shell[data-ui-size='comfortable'] { grid-template-rows: 70px minmax(0, 1fr) 200px; }
      .editor-shell[data-ui-size='comfortable'] .topbar { padding-inline: 20px 22px; }
      .editor-shell[data-ui-size='comfortable'] .brand-mark { width: 36px; height: 36px; }
      .editor-shell[data-ui-size='comfortable'] .brand-block strong { font-size: 16px; }
      .editor-shell[data-ui-size='comfortable'] .brand-block span { font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .top-status { font-size: 14px; }
      .editor-shell[data-ui-size='comfortable'] .icon-button { width: 38px; height: 38px; font-size: 22px; }
      .editor-shell[data-ui-size='comfortable'] .close-button { height: 38px; padding-inline: 16px; font-size: 14px; }
      .editor-shell[data-ui-size='comfortable'] .ui-size-controls { height: 38px; grid-template-columns: 36px 48px 36px; }
      .editor-shell[data-ui-size='comfortable'] .ui-size-controls button { width: 32px; height: 30px; font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .ui-size-label { font-size: 11px; }
      .editor-shell[data-ui-size='comfortable'] .workspace { grid-template-columns: 136px minmax(0, 1fr) 348px; }
      .editor-shell[data-ui-size='comfortable'] .toolrail { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: max-content; align-content: start; gap: 5px; padding: 10px; }
      .editor-shell[data-ui-size='comfortable'] .tool-button { width: 100%; height: 54px; gap: 4px; font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .tool-glyph { width: 26px; height: 26px; border-radius: 8px; font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .tool-divider { grid-column: 1 / -1; width: 44px; margin: 3px auto; }
      .editor-shell[data-ui-size='comfortable'] .intent-rail { grid-column: 1 / -1; width: 100%; padding: 4px; gap: 4px; }
      .editor-shell[data-ui-size='comfortable'] .intent-rail button { height: 32px; font-size: 11px; }
      .editor-shell[data-ui-size='comfortable'] .inspector-heading { min-height: 76px; padding: 18px 20px 15px; }
      .editor-shell[data-ui-size='comfortable'] .inspector-heading > span { font-size: 15px; }
      .editor-shell[data-ui-size='comfortable'] .inspector-heading small { font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .inspector-form { padding: 20px; }
      .editor-shell[data-ui-size='comfortable'] .field-label { font-size: 13px; }
      .editor-shell[data-ui-size='comfortable'] .intent-options button { height: 56px; }
      .editor-shell[data-ui-size='comfortable'] .intent-options button strong { font-size: 13px; }
      .editor-shell[data-ui-size='comfortable'] .intent-options button span { font-size: 11px; }
      .editor-shell[data-ui-size='comfortable'] .color-palette { grid-template-columns: repeat(6, 36px); gap: 9px; }
      .editor-shell[data-ui-size='comfortable'] .color-swatch { width: 36px; height: 36px; }
      .editor-shell[data-ui-size='comfortable'] .width-button { height: 36px; font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .instruction-input { min-height: 148px; font-size: 14px; }
      .editor-shell[data-ui-size='comfortable'] .field-help { font-size: 11px; }
      .editor-shell[data-ui-size='comfortable'] .duplicate-button,
      .editor-shell[data-ui-size='comfortable'] .delete-button { height: 42px; font-size: 13px; }
      .editor-shell[data-ui-size='comfortable'] .briefbar { padding: 15px 20px 17px; }
      .editor-shell[data-ui-size='comfortable'] .brief-head { height: 40px; }
      .editor-shell[data-ui-size='comfortable'] .brief-head strong { font-size: 14px; }
      .editor-shell[data-ui-size='comfortable'] .completion-note,
      .editor-shell[data-ui-size='comfortable'] .global-note-wrap { font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .policy-lock { height: 24px; font-size: 11px; }
      .editor-shell[data-ui-size='comfortable'] .global-note { height: 34px; font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .brief-body { height: 125px; }
      .editor-shell[data-ui-size='comfortable'] .brief-item { flex-basis: 258px; padding: 14px; }
      .editor-shell[data-ui-size='comfortable'] .item-label,
      .editor-shell[data-ui-size='comfortable'] .item-intent { font-size: 11px; }
      .editor-shell[data-ui-size='comfortable'] .item-copy { font-size: 12px; }
      .editor-shell[data-ui-size='comfortable'] .brief-actions { width: 420px; grid-template-rows: 44px 1fr; }
      .editor-shell[data-ui-size='comfortable'] .secondary-button,
      .editor-shell[data-ui-size='comfortable'] .primary-button { font-size: 13px; }
      .editor-shell[data-ui-size='comfortable'] .primary-button { font-size: 15px; }

      .editor-shell[data-ui-size='large'] { grid-template-rows: 76px minmax(0, 1fr) 218px; }
      .editor-shell[data-ui-size='large'] .topbar { padding-inline: 24px 26px; }
      .editor-shell[data-ui-size='large'] .brand-mark { width: 42px; height: 42px; }
      .editor-shell[data-ui-size='large'] .brand-block strong { font-size: 18px; }
      .editor-shell[data-ui-size='large'] .brand-block span { font-size: 14px; }
      .editor-shell[data-ui-size='large'] .top-status { font-size: 16px; }
      .editor-shell[data-ui-size='large'] .icon-button { width: 44px; height: 44px; font-size: 25px; }
      .editor-shell[data-ui-size='large'] .close-button { height: 44px; padding-inline: 19px; font-size: 15px; }
      .editor-shell[data-ui-size='large'] .ui-size-controls { height: 44px; grid-template-columns: 40px 56px 40px; }
      .editor-shell[data-ui-size='large'] .ui-size-controls button { width: 36px; height: 36px; font-size: 13px; }
      .editor-shell[data-ui-size='large'] .ui-size-label { font-size: 12px; }
      .editor-shell[data-ui-size='large'] .workspace { grid-template-columns: 156px minmax(0, 1fr) 420px; }
      .editor-shell[data-ui-size='large'] .toolrail { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: max-content; align-content: start; gap: 6px; padding: 12px; }
      .editor-shell[data-ui-size='large'] .tool-button { width: 100%; height: 64px; gap: 5px; border-radius: 13px; font-size: 14px; }
      .editor-shell[data-ui-size='large'] .tool-glyph { width: 30px; height: 30px; border-radius: 9px; font-size: 13px; }
      .editor-shell[data-ui-size='large'] .tool-divider { grid-column: 1 / -1; width: 54px; margin: 3px auto; }
      .editor-shell[data-ui-size='large'] .intent-rail { grid-column: 1 / -1; width: 100%; padding: 5px; gap: 5px; border-radius: 13px; }
      .editor-shell[data-ui-size='large'] .intent-rail button { height: 38px; border-radius: 9px; font-size: 13px; }
      .editor-shell[data-ui-size='large'] .inspector-heading { min-height: 86px; padding: 21px 24px 17px; }
      .editor-shell[data-ui-size='large'] .inspector-heading > span { font-size: 17px; }
      .editor-shell[data-ui-size='large'] .inspector-heading small { font-size: 13px; }
      .editor-shell[data-ui-size='large'] .inspector-form { padding: 24px; }
      .editor-shell[data-ui-size='large'] .field-label { font-size: 15px; }
      .editor-shell[data-ui-size='large'] .intent-options button { height: 64px; padding-inline: 12px; }
      .editor-shell[data-ui-size='large'] .intent-options button strong { font-size: 15px; }
      .editor-shell[data-ui-size='large'] .intent-options button span { font-size: 12px; }
      .editor-shell[data-ui-size='large'] .color-palette { grid-template-columns: repeat(6, 42px); gap: 10px; }
      .editor-shell[data-ui-size='large'] .color-swatch { width: 42px; height: 42px; border-radius: 11px; }
      .editor-shell[data-ui-size='large'] .width-button { height: 42px; font-size: 13px; }
      .editor-shell[data-ui-size='large'] .instruction-input { min-height: 170px; font-size: 15px; }
      .editor-shell[data-ui-size='large'] .field-help { font-size: 12px; }
      .editor-shell[data-ui-size='large'] .duplicate-button,
      .editor-shell[data-ui-size='large'] .delete-button { height: 48px; font-size: 14px; }
      .editor-shell[data-ui-size='large'] .briefbar { padding: 17px 24px 20px; }
      .editor-shell[data-ui-size='large'] .brief-head { height: 44px; }
      .editor-shell[data-ui-size='large'] .brief-head strong { font-size: 16px; }
      .editor-shell[data-ui-size='large'] .completion-note,
      .editor-shell[data-ui-size='large'] .global-note-wrap { font-size: 13px; }
      .editor-shell[data-ui-size='large'] .policy-lock { height: 28px; padding-inline: 10px; font-size: 12px; }
      .editor-shell[data-ui-size='large'] .global-note { height: 40px; font-size: 13px; }
      .editor-shell[data-ui-size='large'] .brief-body { height: 137px; }
      .editor-shell[data-ui-size='large'] .brief-item { flex-basis: 294px; padding: 17px; }
      .editor-shell[data-ui-size='large'] .item-label,
      .editor-shell[data-ui-size='large'] .item-intent { font-size: 12px; }
      .editor-shell[data-ui-size='large'] .item-copy { font-size: 13px; }
      .editor-shell[data-ui-size='large'] .brief-actions { width: 468px; grid-template-rows: 48px 1fr; gap: 10px; }
      .editor-shell[data-ui-size='large'] .secondary-button,
      .editor-shell[data-ui-size='large'] .primary-button { font-size: 14px; }
      .editor-shell[data-ui-size='large'] .primary-button { font-size: 17px; }
      @media (max-width: 1080px) {
        .workspace { grid-template-columns: 68px minmax(0, 1fr) 256px; }
        .tool-button { width: 50px; }
        .brief-actions { width: 318px; }
        .brief-item { flex-basis: 202px; }
      }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { animation: none !important; transition: none !important; }
      }
      @media (prefers-reduced-transparency: reduce) {
        .zoom-controls { backdrop-filter: none; background: #1d201f; }
      }
    `;
  }

  function createArrowDefs() {
    return svg("defs", {}, [
      svg("marker", { id: "pixelbrief-arrow", markerWidth: 14, markerHeight: 14, refX: 11, refY: 7, orient: "auto", markerUnits: "strokeWidth" }, [
        svg("path", { d: "M 1 1 L 12 7 L 1 13 z", fill: "context-stroke" })
      ])
    ]);
  }

  function svg(tag, attributes = {}, children = []) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
    children.forEach((child) => element.appendChild(child));
    return element;
  }

  function isEditableKeyboardTarget(target) {
    return target instanceof HTMLInputElement
      || target instanceof HTMLTextAreaElement
      || target instanceof HTMLSelectElement
      || (target instanceof HTMLElement && target.isContentEditable);
  }

  function supportsIntent(type) {
    return type === "region" || type === "lasso" || type === "brush";
  }

  function labelPrefix(type, intent = "edit") {
    if (intent === "protect" && supportsIntent(type)) return "Lock";
    if (supportsIntent(type)) return "Edit";
    return "Mark";
  }

  function annotationColorStyle(color, width = 5) {
    const safeColor = ANNOTATION_COLORS.some((item) => item.value === color) ? color : ACCENT;
    const safeWidth = ANNOTATION_WIDTHS.some((item) => item.value === Number(width)) ? Number(width) : 5;
    return [
      `--annotation-color:${safeColor}`,
      `--annotation-fill:${hexToRgba(safeColor, .12)}`,
      `--annotation-selected-fill:${hexToRgba(safeColor, .2)}`,
      `--annotation-text:${contrastTextColor(safeColor)}`,
      `--annotation-contrast:${contrastTextColor(safeColor)}`,
      `--annotation-width:${safeWidth}`
    ].join(";");
  }

  function cloneGeometry(geometry) {
    return JSON.parse(JSON.stringify(geometry));
  }

  function geometryBounds(geometry, type) {
    if (type === "region") return { x: geometry.x, y: geometry.y, w: geometry.w, h: geometry.h };
    if (type === "mark") return { x: geometry.x, y: geometry.y, w: 0, h: 0 };
    if (type === "arrow") {
      return {
        x: Math.min(geometry.x1, geometry.x2),
        y: Math.min(geometry.y1, geometry.y2),
        w: Math.abs(geometry.x2 - geometry.x1),
        h: Math.abs(geometry.y2 - geometry.y1)
      };
    }
    return pointsBounds(geometry.points);
  }

  function translateGeometry(geometry, type, dx, dy) {
    const copy = cloneGeometry(geometry);
    const bounds = geometryBounds(copy, type);
    const safeDx = clamp(dx, -bounds.x, 1000 - bounds.x - bounds.w);
    const safeDy = clamp(dy, -bounds.y, 1000 - bounds.y - bounds.h);
    if (type === "region" || type === "mark") {
      copy.x += safeDx;
      copy.y += safeDy;
    } else if (type === "arrow") {
      copy.x1 += safeDx;
      copy.y1 += safeDy;
      copy.x2 += safeDx;
      copy.y2 += safeDy;
    } else {
      copy.points = copy.points.map((point) => ({ x: point.x + safeDx, y: point.y + safeDy }));
    }
    return copy;
  }

  function transformGeometry(geometry, type, handle, point) {
    const copy = cloneGeometry(geometry);
    if (type === "region") {
      const opposite = {
        nw: { x: copy.x + copy.w, y: copy.y + copy.h },
        ne: { x: copy.x, y: copy.y + copy.h },
        se: { x: copy.x, y: copy.y },
        sw: { x: copy.x + copy.w, y: copy.y }
      }[handle];
      if (!opposite) return copy;
      const x = handle === "nw" || handle === "sw" ? Math.min(point.x, opposite.x - 16) : Math.max(point.x, opposite.x + 16);
      const y = handle === "nw" || handle === "ne" ? Math.min(point.y, opposite.y - 16) : Math.max(point.y, opposite.y + 16);
      return normalizeRect(opposite, { x: clamp(x, 0, 1000), y: clamp(y, 0, 1000) });
    }
    if (type === "arrow") {
      if (handle === "start") {
        copy.x1 = point.x;
        copy.y1 = point.y;
      }
      if (handle === "end") {
        copy.x2 = point.x;
        copy.y2 = point.y;
      }
    }
    return copy;
  }

  function hexToRgba(color, alpha) {
    const value = color.replace("#", "");
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  function contrastTextColor(color) {
    const value = color.replace("#", "");
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);
    const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
    return luminance > 155 ? "#111827" : "#f8fafc";
  }

  function labelAnchor(annotation) {
    const g = annotation.geometry;
    if (annotation.type === "region") return { x: clamp(g.x, 0, 820), y: Math.max(46, g.y) };
    if (annotation.type === "mark") return { x: clamp(g.x + 24, 0, 820), y: Math.max(46, g.y) };
    if (annotation.type === "arrow") return { x: clamp(g.x2 + 18, 0, 820), y: Math.max(46, g.y2) };
    const bounds = pointsBounds(g.points);
    return { x: clamp(bounds.x, 0, 820), y: Math.max(46, bounds.y) };
  }

  function coordinateText(annotation) {
    const g = annotation.geometry;
    if (annotation.type === "region") return `x:${round(g.x)} y:${round(g.y)} w:${round(g.w)} h:${round(g.h)}`;
    if (annotation.type === "mark") return `x:${round(g.x)} y:${round(g.y)}`;
    if (annotation.type === "arrow") return `起点 ${round(g.x1)},${round(g.y1)} 终点 ${round(g.x2)},${round(g.y2)}`;
    const bounds = pointsBounds(g.points);
    return `范围 x:${round(bounds.x)} y:${round(bounds.y)} w:${round(bounds.w)} h:${round(bounds.h)}`;
  }

  function coordinatePrompt(annotation) {
    const g = annotation.geometry;
    if (annotation.type === "region") return `[区域 x=${round(g.x)}, y=${round(g.y)}, 宽=${round(g.w)}, 高=${round(g.h)}]`;
    if (annotation.type === "mark") return `[点位 x=${round(g.x)}, y=${round(g.y)}]`;
    if (annotation.type === "arrow") return `[箭头指向 x=${round(g.x2)}, y=${round(g.y2)}]`;
    const bounds = pointsBounds(g.points);
    return `[${annotation.type === "lasso" ? "套索" : "画笔"}范围 x=${round(bounds.x)}, y=${round(bounds.y)}, 宽=${round(bounds.w)}, 高=${round(bounds.h)}]`;
  }

  function drawAnnotations(context, annotations, width, height) {
    const sx = width / 1000;
    const sy = height / 1000;
    const unit = Math.max(1, Math.min(sx, sy));
    context.save();
    context.lineJoin = "round";
    context.lineCap = "round";

    annotations.forEach((annotation) => {
      const g = annotation.geometry;
      const color = annotation.color || ACCENT;
      const fillColor = hexToRgba(color, .13);
      const strokeWidth = annotation.strokeWidth || 5;
      context.strokeStyle = color;
      context.fillStyle = fillColor;
      context.lineWidth = Math.max(3, unit * strokeWidth);
      if (annotation.type === "region") {
        context.fillRect(g.x * sx, g.y * sy, g.w * sx, g.h * sy);
        context.strokeRect(g.x * sx, g.y * sy, g.w * sx, g.h * sy);
      }
      if (annotation.type === "mark") {
        context.beginPath();
        context.arc(g.x * sx, g.y * sy, Math.max(10, unit * 16), 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.beginPath();
        context.fillStyle = color;
        context.arc(g.x * sx, g.y * sy, Math.max(4, unit * 6), 0, Math.PI * 2);
        context.fill();
        context.fillStyle = fillColor;
      }
      if (annotation.type === "arrow") drawCanvasArrow(context, g.x1 * sx, g.y1 * sy, g.x2 * sx, g.y2 * sy, Math.max(12, unit * 20), color);
      if (annotation.type === "brush") {
        context.beginPath();
        g.points.forEach((point, index) => index ? context.lineTo(point.x * sx, point.y * sy) : context.moveTo(point.x * sx, point.y * sy));
        context.lineWidth = Math.max(6, unit * strokeWidth);
        context.stroke();
      }
      if (annotation.type === "lasso") {
        context.beginPath();
        g.points.forEach((point, index) => index ? context.lineTo(point.x * sx, point.y * sy) : context.moveTo(point.x * sx, point.y * sy));
        context.closePath();
        context.fill();
        context.stroke();
      }
      drawCanvasLabel(context, annotation.label, labelAnchor(annotation), sx, sy, unit, color);
    });
    context.restore();
  }

  function drawCanvasArrow(context, x1, y1, x2, y2, size, color) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.save();
    context.translate(x2, y2);
    context.rotate(angle);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(-size, size * .55);
    context.lineTo(-size, -size * .55);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawCanvasLabel(context, label, anchor, sx, sy, unit, color) {
    const fontSize = Math.max(16, unit * 22);
    context.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const paddingX = Math.max(9, unit * 12);
    const height = fontSize + Math.max(10, unit * 12);
    const width = context.measureText(label).width + paddingX * 2;
    const x = anchor.x * sx;
    const y = anchor.y * sy - height - Math.max(3, unit * 4);
    context.fillStyle = color;
    roundRect(context, x, y, width, height, Math.max(6, unit * 8));
    context.fill();
    context.fillStyle = contrastTextColor(color);
    context.textBaseline = "middle";
    context.fillText(label, x + paddingX, y + height / 2 + 1);
    context.fillStyle = hexToRgba(color, .13);
  }

  function roundRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function normalizeRect(a, b) {
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
  }

  function pointsBounds(points) {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }

  function polygonArea(points) {
    if (points.length < 3) return 0;
    return Math.abs(points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0) / 2);
  }

  function simplifyPoints(points, minDistance) {
    return points.filter((point, index) => index === 0 || index === points.length - 1 || distance(point, points[index - 1]) >= minDistance);
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function uid() {
    return `pb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function simpleHash(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function round(value) {
    return Math.round(value);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function loadImage(src, cors = false) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      if (cors) image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Canvas export failed")), "image/png");
      } catch (error) {
        reject(error);
      }
    });
  }

  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.cssText = "position:fixed;left:-9999px;top:0;";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }

  async function copyImage(blob) {
    if (!navigator.clipboard?.write || !globalThis.ClipboardItem) throw new Error("Image clipboard unavailable");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function placeCaretAtEnd(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  window.__pixelBriefController = new PixelBriefController();
})();
