!ifdef BUILD_UNINSTALLER
  ; To uninstall for all users, the uninstaller starts itself again as administrator and waits.
  ; Both have to be outside the installation folder, otherwise that folder can't be removed.
  !include UAC.nsh
  !macroundef UAC_RunElevated
  !macro UAC_RunElevated
    SetOutPath $TEMP
    UAC::_ 0
  !macroend
!endif

; Uninstalling and updating delete everything in the installation folder. When the chosen folder already
; contains other files, or is the folder in which the playlists are stored, a subfolder is used instead.
!macro customPageAfterChangeDir
  ; This runs before the files are installed
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW useSeparateInstallationFolder

  Function useSeparateInstallationFolder
    SetShellVarContext current
    StrCpy $1 "$MUSIC\${APP_FILENAME}"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}

    ${DirState} "$INSTDIR" $0
    ${if} $0 == 1
    ${andIfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${orIf} $INSTDIR == $1
      StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
    ${endif}
  FunctionEnd
!macroend

; The installer makes these associations the default, but the uninstaller doesn't undo that.
; Older installers saved the previous default in a "_backup" value.
!macro restoreFileAssociation EXT FILECLASS
  ReadRegStr $R0 SHELL_CONTEXT "Software\Classes\.${EXT}" ""
  ReadRegStr $R1 SHELL_CONTEXT "Software\Classes\.${EXT}" "${FILECLASS}_backup"
  ${if} $R0 == "${FILECLASS}"
    ${if} $R1 == ""
    ${orIf} $R1 == "${FILECLASS}"
      DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}" ""
    ${else}
      WriteRegStr SHELL_CONTEXT "Software\Classes\.${EXT}" "" "$R1"
    ${endif}
  ${endif}
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}" "${FILECLASS}_backup"
!macroend

!macro customUnInstall
  SetShellVarContext current
  MessageBox MB_YESNO "Do you also want to delete all configuration data? This will delete your collection, settings and your song ratings. It is recommended to keep them if you plan to install Dopamine again later." \
    /SD IDNO IDNO Skipped IDYES Accepted

  Accepted:
    RMDir /r "$APPDATA\${APP_FILENAME}"
    !ifdef APP_PRODUCT_FILENAME
      RMDir /r "$APPDATA\${APP_PRODUCT_FILENAME}"
    !endif
    Goto done
  Skipped:
    Goto done
  done:

  ; The installer also runs the uninstaller of the previous version when updating
  ${ifNot} ${isUpdated}
    RMDir /r "$LOCALAPPDATA\dopamine-updater"
  ${endif}

  ; The rest of the uninstaller needs this to clean up an installation for all users
  ${if} $installMode == "all"
    SetShellVarContext all
  ${endif}

  ${ifNot} ${isUpdated}
    !insertmacro restoreFileAssociation "mp3" "MP3 Files"
    !insertmacro restoreFileAssociation "flac" "FLAC Files"
    !insertmacro restoreFileAssociation "ogg" "OGG Files"
    !insertmacro restoreFileAssociation "m4a" "M4A Files"
    !insertmacro restoreFileAssociation "opus" "OPUS Files"
    !insertmacro restoreFileAssociation "wav" "WAV Files"
    !insertmacro restoreFileAssociation "caf" "CAF Files"
    !insertmacro restoreFileAssociation "aac" "AAC Files"
    !insertmacro restoreFileAssociation "m4r" "M4R Files"
    !insertmacro restoreFileAssociation "oga" "OGA Files"
    !insertmacro restoreFileAssociation "aif" "AIFF Files"
    !insertmacro restoreFileAssociation "aiff" "AIFF Files"
    !insertmacro restoreFileAssociation "aifc" "AIFF Files"
  ${endif}
!macroend
