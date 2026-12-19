(() => {
  "use strict";

  const POST_REACTIONS = [
    { value: "like", label: "ถูกใจ", emoji: "👍" },
    { value: "love", label: "รัก", emoji: "❤️" },
    { value: "care", label: "เป็นห่วง", emoji: "🤗" },
    { value: "haha", label: "หัวเราะ", emoji: "😂" },
    { value: "angry", label: "โกรธ", emoji: "😡" },
    { value: "sad", label: "เศร้า", emoji: "😢" }
  ];
  const COMMENT_REACTIONS = POST_REACTIONS.concat([
    { value: "wow", label: "ว้าว", emoji: "😮" }
  ]);
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const LEGACY_STICKERS = [
    { value: "heart-eyes", label: "รักเลย", emoji: "😍" },
    { value: "laugh", label: "ขำมาก", emoji: "🤣" },
    { value: "thank-you", label: "ขอบคุณ", emoji: "🙏" },
    { value: "congrats", label: "ยินดีด้วย", emoji: "🎉" },
    { value: "fire", label: "สุดยอด", emoji: "🔥" },
    { value: "fighting", label: "สู้ ๆ", emoji: "💪" },
    { value: "okay", label: "โอเค", emoji: "👌" },
    { value: "hug", label: "กอดนะ", emoji: "🤗" },
    { value: "cry", label: "ฮือ ๆ", emoji: "😭" },
    { value: "cool", label: "เจ๋งมาก", emoji: "😎" },
    { value: "sleep", label: "ฝันดี", emoji: "😴" },
    { value: "monkey", label: "ลิง APES", emoji: "🐵" }
  ];
  const stickerBody = sticker => "[[APES_STICKER:" + sticker.value + "]]";
  const stickerFromBody = body => {
    const momoSticker = window.apesStickers?.parse(body);
    if (momoSticker) return momoSticker;
    const match = String(body || "").trim().match(/^\[\[APES_STICKER:([a-z0-9-]+)\]\]$/);
    return match ? LEGACY_STICKERS.find(item => item.value === match[1]) || null : null;
  };
  const profileLabel = (lookup, id) => {
    const value = typeof lookup === "function" ? lookup(id) : lookup?.get?.(id);
    if (typeof value === "string") return { display_name: value };
    return value || { display_name: "สมาชิก APES" };
  };
  const notify = (callback, message) => {
    if (typeof callback === "function") callback(message);
  };

  async function saveReaction(client, tableName, entityColumn, entityId, userId, current, next) {
    const table = client.from(tableName);
    if (!next) {
      return table.delete().eq(entityColumn, entityId).eq("user_id", userId);
    }
    if (current) {
      let response = await table.update({ reaction: next })
        .eq(entityColumn, entityId).eq("user_id", userId)
        .select(entityColumn).maybeSingle();
      if (!response.error && !response.data) {
        response = await table.insert({ [entityColumn]: entityId, user_id: userId, reaction: next });
      }
      return response;
    }
    let response = await table.insert({ [entityColumn]: entityId, user_id: userId, reaction: next });
    if (response.error?.code === "23505") {
      response = await table.update({ reaction: next })
        .eq(entityColumn, entityId).eq("user_id", userId)
        .select(entityColumn).maybeSingle();
    }
    return response;
  }

  function createReactionControl(options = {}) {
    const {
      client, tableName, entityColumn, entityId, rows = [], userId,
      disabled = false, comment = false, onChange, notifyUser
    } = options;
    const types = comment ? COMMENT_REACTIONS : POST_REACTIONS;
    const state = rows.map(row => ({ ...row }));
    let current = state.find(row => row.user_id === userId)?.reaction || null;
    let pending = false;
    const wrapper = make("div", comment ? "community-comment-reaction-control" : "community-reaction-control");
    const summary = make("div", comment ? "community-comment-reaction-summary" : "community-reaction-summary");
    const trigger = make("button", comment ? "community-comment-reaction-trigger" : "community-reaction-trigger",
      current ? "" : "🙂 แสดงความรู้สึก");
    trigger.type = "button";
    trigger.disabled = disabled || !userId;
    trigger.title = disabled ? "ต้องเข้าสู่ระบบก่อนแสดงความรู้สึก" : "เลือกความรู้สึก";
    const picker = make("div", comment ? "community-comment-reaction-picker" : "community-reaction-picker");
    picker.hidden = true;

    const renderSummary = () => {
      summary.replaceChildren();
      types.forEach(type => {
        const count = state.filter(row => row.reaction === type.value).length;
        if (count) summary.append(make("span",
          comment ? "community-comment-reaction-count" : "community-reaction-count",
          type.emoji + " " + count.toLocaleString("th-TH")));
      });
      summary.hidden = summary.childNodes.length === 0;
    };
    const renderPicker = () => {
      picker.replaceChildren();
      types.forEach(type => {
        const option = make("button",
          comment ? "community-comment-reaction-option" : "community-reaction-option",
          type.emoji + " " + type.label);
        option.type = "button";
        option.title = type.label;
        option.addEventListener("click", () => {
          const next = comment && current === type.value ? null : type.value;
          save(next, option);
        });
        picker.append(option);
      });
      if (current) {
        const remove = make("button",
          comment ? "community-comment-reaction-remove" : "community-reaction-remove",
          comment ? "ยกเลิกความรู้สึก" : "ยกเลิก");
        remove.type = "button";
        remove.addEventListener("click", () => save(null, remove));
        picker.append(remove);
      }
    };
    const refresh = () => {
      const selected = types.find(item => item.value === current);
      trigger.textContent = selected ? selected.emoji + " " + selected.label : "🙂 แสดงความรู้สึก";
      trigger.classList.toggle("selected", Boolean(selected));
      renderSummary();
      renderPicker();
    };
    const save = async (next, button) => {
      if (pending || disabled || !userId) return;
      pending = true;
      trigger.disabled = true;
      if (button) button.disabled = true;
      const previous = current;
      try {
        const response = await saveReaction(client, tableName, entityColumn, entityId, userId, current, next);
        if (response.error) throw response.error;
        const ownIndex = state.findIndex(row => row.user_id === userId);
        if (ownIndex >= 0) state.splice(ownIndex, 1);
        if (next) state.push({ [entityColumn]: entityId, user_id: userId, reaction: next });
        current = next;
        refresh();
        picker.hidden = true;
        if (typeof onChange === "function") onChange(state, current);
      } catch (error) {
        current = previous;
        refresh();
        notify(notifyUser, "บันทึกความรู้สึกไม่สำเร็จ: " + (error?.message || "เกิดข้อผิดพลาด"));
      } finally {
        pending = false;
        trigger.disabled = disabled || !userId;
      }
    };
    trigger.addEventListener("click", () => { picker.hidden = !picker.hidden; });
    wrapper.append(trigger, picker);
    refresh();
    if (comment) {
      const container = make("div", "community-comment-tools community-comment-reaction-tools");
      container.append(summary, wrapper);
      return container;
    }
    const container = make("div", "community-post-reaction-controls");
    container.append(summary, wrapper);
    return container;
  }

  function renderCommentContent(body) {
    const sticker = stickerFromBody(body);
    if (!sticker) return window.apesCreateRichText?.(body, "community-comment-rich-text") || make("p", "", body);
    if (window.apesStickers?.render) {
      const rendered = window.apesStickers.render(sticker);
      if (rendered) return rendered;
    }
    const view = make("div", "community-comment-sticker");
    view.append(make("span", "community-comment-sticker-art", sticker.emoji));
    view.append(make("small", "", sticker.label));
    return view;
  }

  function makeStickerComposer(onChoose, client) {
    if (!window.apesStickers?.createPicker) return make("span", "community-note", "สติ๊กเกอร์ยังโหลดไม่พร้อม");
    return window.apesStickers.createPicker({
      buttonLabel: "🎨 สติ๊กเกอร์",
      client,
      onChoose
    });
  }

  function createCommentThread(options = {}) {
    const {
      client, tableName, reactionTable, postId, user, initialComments = [],
      initialReactions = [], profileLookup, notifyUser, onCountChange, maxLength = 1500
    } = options;
    const panel = make("section", "community-comment-list apes-shared-comment-thread");
    const olderList = make("div", "apes-shared-older-comments");
    const olderToggle = make("button", "community-comment-more", "");
    olderToggle.type = "button";
    const latestWrap = make("div", "apes-shared-latest-comment");
    const rootForm = make("form", "community-comment-form");
    const rootInput = make("input");
    rootInput.type = "text";
    rootInput.maxLength = maxLength;
    rootInput.placeholder = "เขียนความคิดเห็น...";
    const rootSend = make("button", "community-soft-button", "ส่ง");
    rootSend.type = "submit";
    rootForm.append(rootInput, rootSend, makeStickerComposer(sticker => submitComment(null, stickerBody(sticker)), client));
    let comments = [...initialComments].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    let reactions = [...initialReactions];
    let expandedOlder = false;
    const expandedReplies = new Set();
    const replyForms = new Set();
    let rootCount = 1;

    const repliesFor = parentId => comments
      .filter(comment => comment.parent_id === parentId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const roots = () => comments.filter(comment => !comment.parent_id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const countAll = () => comments.length;
    const getReactionRows = commentId => reactions.filter(row => row.comment_id === commentId);
    const updateReactionRows = (commentId, nextRows) => {
      reactions = reactions.filter(row => row.comment_id !== commentId).concat(nextRows);
    };
    const profile = id => profileLabel(profileLookup, id);

    async function submitComment(parentId, forcedBody) {
      const input = parentId
        ? panel.querySelector('[data-reply-form="' + parentId + '"] input')
        : rootInput;
      const button = parentId
        ? panel.querySelector('[data-reply-form="' + parentId + '"] button[type="submit"]')
        : rootSend;
      const body = String(forcedBody !== undefined ? forcedBody : input?.value || "").trim();
      if (!user?.id || !body || !button || button.disabled) return false;
      button.disabled = true;
      try {
        const { data, error } = await client.from(tableName)
          .insert({ post_id: postId, parent_id: parentId, author_id: user.id, body })
          .select("id,post_id,parent_id,author_id,body,created_at,updated_at").single();
        if (error) throw error;
        comments.push(data);
        comments.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        if (input) input.value = "";
        if (parentId) expandedReplies.add(parentId);
        else expandedOlder = false;
        render();
        notify(notifyUser, parentId ? "ส่งคำตอบแล้ว" : "ส่งความคิดเห็นแล้ว");
        return true;
      } catch (error) {
        notify(notifyUser, "ส่งความคิดเห็นไม่สำเร็จ: " + (error?.message || "เกิดข้อผิดพลาด"));
        return false;
      } finally {
        button.disabled = false;
      }
    }

    const renderRow = (comment, parent = false) => {
      const wrap = make("div", parent ? "community-comment-reply" : "community-comment-item");
      wrap.dataset.commentId = comment.id;
      const row = make("div", "community-comment");
      const author = profile(comment.author_id);
      const avatar = make("span", "community-comment-avatar apes-profile-clickable", String(author.display_name || "สมาชิก APES").trim().slice(0, 2));
      avatar.dataset.apesProfileId = comment.author_id;
      avatar.setAttribute("role", "button");
      avatar.tabIndex = 0;
      if (author.avatar_url) {
        const img = make("img");
        img.src = author.avatar_url;
        img.alt = "";
        avatar.replaceChildren(img);
      }
      window.apesDecorateOwnerAvatar?.(avatar, comment.author_id);
      window.apesDecorateCareerAvatar?.(avatar, author);
      row.append(avatar);
      const body = make("div", "community-comment-body");
      const name = make("b", "apes-profile-clickable", author.display_name || "สมาชิก APES");
      name.dataset.apesProfileId = comment.author_id;
      name.setAttribute("role", "button");
      name.tabIndex = 0;
      body.append(name);
      if (author.occupation_label) body.append(make("small", "apes-career-label", "อาชีพ: " + author.occupation_label));
      body.append(renderCommentContent(comment.body));
      row.append(body);
      if (comment.author_id === user?.id && !String(comment.id).startsWith("pending-")) {
        const edit = make("button", "community-comment-edit", "แก้ไข");
        edit.type = "button";
        edit.addEventListener("click", () => {
          const editor = make("form", "community-comment-form apes-shared-comment-edit");
          const textarea = make("textarea");
          textarea.maxLength = maxLength;
          textarea.value = comment.body;
          const save = make("button", "community-soft-button", "บันทึก");
          save.type = "submit";
          const cancel = make("button", "community-soft-button", "ยกเลิก");
          cancel.type = "button";
          cancel.addEventListener("click", () => editor.remove());
          editor.append(textarea, save, cancel);
          row.hidden = true;
          cancel.addEventListener("click", () => { row.hidden = false; });
          editor.addEventListener("submit", async event => {
            event.preventDefault();
            const nextBody = textarea.value.trim();
            if (!nextBody || save.disabled) return;
            save.disabled = true;
            const { data, error } = await client.from(tableName)
              .update({ body: nextBody, updated_at: new Date().toISOString() })
              .eq("id", comment.id).eq("author_id", user.id)
              .select("id,body,updated_at").maybeSingle();
            if (error || !data) {
              notify(notifyUser, "แก้ไขความคิดเห็นไม่สำเร็จ" + (error?.message ? ": " + error.message : ""));
              save.disabled = false;
              row.hidden = false;
              return;
            }
            comment.body = data.body;
            render();
          });
          wrap.append(editor);
          textarea.focus();
        });
        row.append(edit);
        const remove = make("button", "community-comment-delete", "ลบ");
        remove.type = "button";
        remove.addEventListener("click", async () => {
          if (!window.confirm("ต้องการลบความคิดเห็นนี้หรือไม่?")) return;
          remove.disabled = true;
          const { error } = await client.from(tableName).delete().eq("id", comment.id).eq("author_id", user.id);
          if (error) {
            notify(notifyUser, "ลบความคิดเห็นไม่สำเร็จ: " + error.message);
            remove.disabled = false;
            return;
          }
          const removedIds = new Set([comment.id, ...comments.filter(item => item.parent_id === comment.id).map(item => item.id)]);
          comments = comments.filter(item => !removedIds.has(item.id));
          reactions = reactions.filter(item => !removedIds.has(item.comment_id));
          expandedReplies.delete(comment.id);
          replyForms.delete(comment.id);
          render();
        });
        row.append(remove);
      }
      wrap.append(row);
      const commentReactionControl = createReactionControl({
        client, tableName: reactionTable, entityColumn: "comment_id", entityId: comment.id,
        rows: getReactionRows(comment.id), userId: user?.id, comment: true, notifyUser,
        onChange: nextRows => updateReactionRows(comment.id, nextRows)
      });
      wrap.append(commentReactionControl);

      if (!parent) {
        const tools = make("div", "community-comment-tools");
        const reply = make("button", "community-comment-reply-button", "ตอบกลับ");
        reply.type = "button";
        reply.disabled = !user?.id;
        reply.addEventListener("click", () => {
          if (replyForms.has(comment.id)) replyForms.delete(comment.id);
          else replyForms.add(comment.id);
          render();
        });
        tools.append(reply);
        const replies = repliesFor(comment.id);
        if (replies.length) tools.append(make("span", "community-comment-reply-count", replies.length + " คำตอบ"));
        wrap.append(tools);
        if (replyForms.has(comment.id) && user?.id) {
          const form = make("form", "community-comment-form community-reply-form");
          form.dataset.replyForm = comment.id;
          const input = make("input");
          input.type = "text";
          input.maxLength = maxLength;
          input.placeholder = "เขียนคำตอบ...";
          const send = make("button", "community-soft-button", "ตอบ");
          send.type = "submit";
          form.append(input, send, makeStickerComposer(sticker => submitComment(comment.id, stickerBody(sticker)), client));
          form.addEventListener("submit", event => {
            event.preventDefault();
            submitComment(comment.id);
          });
          wrap.append(form);
        }
        if (replies.length) {
          const list = make("div", "community-comment-replies");
          const visible = expandedReplies.has(comment.id) ? replies : replies.slice(0, 2);
          visible.forEach(replyComment => list.append(renderRow(replyComment, true)));
          wrap.append(list);
          if (replies.length > 2) {
            const toggle = make("button", "community-comment-more",
              expandedReplies.has(comment.id) ? "ซ่อนคำตอบ" : "ดูคำตอบทั้งหมด " + replies.length + " รายการ");
            toggle.type = "button";
            toggle.addEventListener("click", () => {
              if (expandedReplies.has(comment.id)) expandedReplies.delete(comment.id);
              else expandedReplies.add(comment.id);
              render();
            });
            wrap.append(toggle);
          }
        }
      }
      return wrap;
    };

    function render() {
      const rootRows = roots();
      const older = rootRows.slice(1);
      olderList.replaceChildren();
      if (expandedOlder) older.forEach(comment => olderList.append(renderRow(comment)));
      olderList.hidden = !expandedOlder || older.length === 0;
      olderToggle.hidden = older.length === 0;
      olderToggle.textContent = expandedOlder
        ? "ซ่อนความคิดเห็น"
        : "ดูความคิดเห็นทั้งหมด " + older.length + " รายการ";
      latestWrap.replaceChildren(rootRows[0] ? renderRow(rootRows[0]) : make("p", "community-empty", "ยังไม่มีความคิดเห็น"));
      panel.replaceChildren();
      panel.append(latestWrap, olderToggle, olderList, rootForm);
      const count = countAll();
      if (typeof onCountChange === "function") onCountChange(count);
    }

    olderToggle.addEventListener("click", () => { expandedOlder = !expandedOlder; render(); });
    rootForm.addEventListener("submit", event => { event.preventDefault(); submitComment(null); });
    render();
    return { element: panel, getCount: countAll, refresh: render };
  }

  window.apesPostInteractions = Object.freeze({
    createReactionControl,
    createCommentThread,
    renderCommentContent,
    stickerBody,
    getReactionTypes: () => POST_REACTIONS.slice(),
    getCommentReactionTypes: () => COMMENT_REACTIONS.slice()
  });
})();