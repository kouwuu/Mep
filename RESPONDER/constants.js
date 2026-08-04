module.exports = {
  EMBED_COLOR: 0x57f287,
  MAX_RESPONDERS_FREE: 6,
  MAX_RESPONDERS_PREMIUM: 15,
  MAX_RESPONDERS_DEV: 50,
  MAX_TRIGGER_LENGTH: 100,
  MAX_REPLY_LENGTH: 1800,

  MATCH_MODES: ["exact", "contains", "startswith"],

  CUSTOM_ID: {
    REMOVE_SELECT: "responder:remove_select",
    REMOVE_CONFIRM: "responder:remove_confirm",
    REMOVE_CANCEL: "responder:remove_cancel",

    CONFIG_SELECT: "responder:config_select",
    CONFIG_EDIT_TRIGGER: "responder:config_edit_trigger",
    CONFIG_EDIT_REPLY: "responder:config_edit_reply",
    CONFIG_EDIT_MATCHMODE: "responder:config_edit_matchmode",
    CONFIG_MATCHMODE_SELECT: "responder:config_matchmode_select",
    CONFIG_BACK: "responder:config_back",

    RESET_CONFIRM: "responder:reset_confirm",
    RESET_CANCEL: "responder:reset_cancel",

    ADD_MODAL: "responder:add_modal",
    EDIT_TRIGGER_MODAL: "responder:edit_trigger_modal",
    EDIT_REPLY_MODAL: "responder:edit_reply_modal",
  },
};
