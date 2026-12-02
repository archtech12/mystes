-- OBS Studio Lua Script: STES 2.0 One-Click Window Capture & Recorder
-- Import in OBS Studio: Tools -> Scripts -> "+" -> select this file.
-- Uses Windows Graphics Capture (WGC) so Tauri/WebView2 windows do not render black.

obs = obslua

local SCENE_NAME = "STES 2.0 Recording"
local SOURCE_NAME = "STES 2.0 Window"

-- OBS Windows window_capture format: "<Title>:<Class>:<Executable>"
-- priority = 2 matches by executable name ("stes.exe") if the title varies.
local window_target = "STES 2.0:Chrome_WidgetWin_1:stes.exe"
local capture_cursor = true

function script_description()
    return [[
<h3>STES 2.0 Demo Recorder</h3>
<p>Creates a scene targeting <b>STES 2.0 (stes.exe)</b> using Windows Graphics Capture (WGC) so the WebView2 UI records cleanly.</p>
<p><b>Steps:</b></p>
<ol>
  <li>Open <b>STES 2.0</b> on your desktop.</li>
  <li>Click <b>Setup STES 2.0 Scene</b> below.</li>
  <li>Click <b>Start Recording</b> (or use OBS's main Start Recording button).</li>
  <li>Upload the saved <code>.mp4</code> from your OBS Videos folder to ChatGPT.</li>
</ol>
]]
end

function script_properties()
    local props = obs.obs_properties_create()

    obs.obs_properties_add_text(
        props,
        "window_target",
        "Target Window (Title:Class:Exe)",
        obs.OBS_TEXT_DEFAULT
    )
    obs.obs_properties_add_bool(props, "capture_cursor", "Capture Mouse Cursor")

    obs.obs_properties_add_button(props, "setup_btn", "1. Setup STES 2.0 Scene", on_setup_scene)
    obs.obs_properties_add_button(props, "start_btn", "2. Start Recording", on_start_recording)
    obs.obs_properties_add_button(props, "stop_btn", "3. Stop Recording", on_stop_recording)

    return props
end

function script_defaults(settings)
    obs.obs_data_set_default_string(settings, "window_target", "STES 2.0:Chrome_WidgetWin_1:stes.exe")
    obs.obs_data_set_default_bool(settings, "capture_cursor", true)
end

function script_update(settings)
    window_target = obs.obs_data_get_string(settings, "window_target")
    capture_cursor = obs.obs_data_get_bool(settings, "capture_cursor")
end

local function find_or_create_scene(name)
    local source = obs.obs_get_source_by_name(name)
    if source ~= nil then
        local scene = obs.obs_scene_from_source(source)
        if scene ~= nil then
            obs.obs_frontend_set_current_scene(source)
            obs.obs_source_release(source)
            return scene
        end
        obs.obs_source_release(source)
    end

    local new_scene = obs.obs_scene_create(name)
    local scene_source = obs.obs_scene_get_source(new_scene)
    obs.obs_frontend_set_current_scene(scene_source)
    return new_scene
end

function on_setup_scene(props, prop)
    local scene = find_or_create_scene(SCENE_NAME)
    if scene == nil then
        obs.script_log(obs.LOG_ERROR, "Failed to create/open scene: " .. SCENE_NAME)
        return true
    end

    -- Remove existing source with same name if present
    local existing_item = obs.obs_scene_find_source(scene, SOURCE_NAME)
    if existing_item ~= nil then
        obs.obs_sceneitem_remove(existing_item)
    end

    local old_source = obs.obs_get_source_by_name(SOURCE_NAME)
    if old_source ~= nil then
        obs.obs_source_release(old_source)
    end

    local settings = obs.obs_data_create()
    obs.obs_data_set_string(settings, "window", window_target)
    obs.obs_data_set_int(settings, "priority", 2) -- 2 = Match title, otherwise find window of same executable
    obs.obs_data_set_int(settings, "method", 2)   -- 2 = Windows 10/11 Graphics Capture (WGC) for WebView2
    obs.obs_data_set_bool(settings, "cursor", capture_cursor)

    local capture_source = obs.obs_source_create("window_capture", SOURCE_NAME, settings, nil)
    obs.obs_data_release(settings)

    if capture_source ~= nil then
        local item = obs.obs_scene_add(scene, capture_source)
        -- Fit source to canvas
        local video_info = obs.obs_video_info()
        if obs.obs_get_video_info(video_info) then
            local bounds = obs.vec2()
            bounds.x = video_info.base_width
            bounds.y = video_info.base_height
            obs.obs_sceneitem_set_bounds_type(item, obs.OBS_BOUNDS_SCALE_INNER)
            obs.obs_sceneitem_set_bounds(item, bounds)
        end
        obs.obs_source_release(capture_source)
        obs.script_log(obs.LOG_INFO, "STES 2.0 scene ready. If the window is blank, select 'STES 2.0 Window' -> Properties and pick STES 2.0.")
    else
        obs.script_log(obs.LOG_ERROR, "Could not create window_capture source.")
    end

    return true
end

function on_start_recording(props, prop)
    if not obs.obs_frontend_recording_active() then
        obs.obs_frontend_recording_start()
        obs.script_log(obs.LOG_INFO, "Recording started.")
    else
        obs.script_log(obs.LOG_INFO, "OBS is already recording.")
    end
    return true
end

function on_stop_recording(props, prop)
    if obs.obs_frontend_recording_active() then
        obs.obs_frontend_recording_stop()
        obs.script_log(obs.LOG_INFO, "Recording stopped.")
    else
        obs.script_log(obs.LOG_INFO, "OBS is not currently recording.")
    end
    return true
end
