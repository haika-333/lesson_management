"use client";

import * as React from "react";
import { styled, CSSObject } from "@mui/material/styles";
import Box from "@mui/material/Box";
import MuiDrawer from "@mui/material/Drawer";
import MuiAppBar, { AppBarProps as MuiAppBarProps } from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import List from "@mui/material/List";
// CssBaseline は app/providers.tsx でグローバルに適用
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import MenuIcon from "@mui/icons-material/Menu";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import PianoRoundedIcon from "@mui/icons-material/PianoRounded";
import SentimentSatisfiedAltRoundedIcon from "@mui/icons-material/SentimentSatisfiedAltRounded";
import StorefrontRoundedIcon from "@mui/icons-material/StorefrontRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import QueueMusicRoundedIcon from "@mui/icons-material/QueueMusicRounded";
import LogoutIcon from "@mui/icons-material/Logout";
import { useRouter } from "next/navigation";
import { theme } from "@/library/theme";
import { getLeaveMessage } from "@/utils/leave-guard";
import { useConfirm } from "@/components/confirm-dialog";
import { Button, useMediaQuery } from "@mui/material";
import { auth } from "@/firebase";

const drawerWidth = 240;

const openedMixin = (): CSSObject => ({
  width: drawerWidth,
  transition: theme.transitions.create("width", {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.enteringScreen,
  }),
  overflowX: "hidden",
});

const closedMixin = (): CSSObject => ({
  transition: theme.transitions.create("width", {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.leavingScreen,
  }),
  overflowX: "hidden",
  width: `calc(${theme.spacing(7)} + 1px)`,
  [theme.breakpoints.up("sm")]: {
    width: `calc(${theme.spacing(8)} + 1px)`,
  },
});

const DrawerHeader = styled("div")(({ theme }) => ({
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  padding: theme.spacing(0, 1),
  // necessary for content to be below app bar
  ...theme.mixins.toolbar,
}));

interface AppBarProps extends MuiAppBarProps {
  open?: boolean;
}

const AppBar = styled(MuiAppBar, {
  shouldForwardProp: (prop) => prop !== "open",
})<AppBarProps>(({ theme }) => ({
  zIndex: theme.zIndex.drawer + 1,
  transition: theme.transitions.create(["width", "margin"], {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.leavingScreen,
  }),
  variants: [
    {
      props: ({ open }) => open,
      style: {
        marginLeft: drawerWidth,
        width: `calc(100% - ${drawerWidth}px)`,
        transition: theme.transitions.create(["width", "margin"], {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.enteringScreen,
        }),
      },
    },
  ],
}));

const Drawer = styled(MuiDrawer, {
  shouldForwardProp: (prop) => prop !== "open",
})(() => ({
  width: drawerWidth,
  flexShrink: 0,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
  variants: [
    {
      props: ({ open }) => open,
      style: {
        ...openedMixin(),
        "& .MuiDrawer-paper": openedMixin(),
      },
    },
    {
      props: ({ open }) => !open,
      style: {
        ...closedMixin(),
        "& .MuiDrawer-paper": closedMixin(),
      },
    },
  ],
}));

const menuList = [
  {
    text: "ホーム",
    icon: <PianoRoundedIcon />,
    link: "/",
  },
  {
    text: "生徒情報",
    icon: <SentimentSatisfiedAltRoundedIcon />,
    link: "/student",
  },
  {
    text: "カレンダー作成",
    icon: <CalendarMonthRoundedIcon />,
    link: "/calendar",
  },
  {
    text: "プログラム作成",
    icon: <QueueMusicRoundedIcon />,
    link: "/program",
  },
  {
    text: "教室設定",
    icon: <StorefrontRoundedIcon />,
    link: "/settings",
  },
];

export default function MenuBar() {
  const router = useRouter();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const [open, setOpen] = React.useState(false);

  const handleDrawerOpen = () => {
    setOpen(true);
  };

  const handleDrawerClose = () => {
    setOpen(false);
  };

  const confirm = useConfirm();

  // 保存していない変更がある画面からは、確かめてから離れる
  const confirmLeave = async () => {
    const leaveMessage = getLeaveMessage();
    if (!leaveMessage) return true;
    return confirm({
      title: leaveMessage,
      confirmLabel: "離れる",
      cancelLabel: "とどまる",
    });
  };

  const handleNavigate = async (link: string) => {
    if (!(await confirmLeave())) return;
    router.push(link);
    if (isMobile) setOpen(false);
  };

  const drawerContent = (
    <>
      <DrawerHeader>
        <IconButton onClick={handleDrawerClose}>
          {theme.direction === "rtl" ? (
            <ChevronRightIcon />
          ) : (
            <ChevronLeftIcon />
          )}
        </IconButton>
      </DrawerHeader>
      <Divider />
      <List>
        {menuList.map((menu) => (
          <ListItem key={menu.text} disablePadding sx={{ display: "block" }}>
            <ListItemButton
              sx={[
                { minHeight: 48, px: 2.5 },
                isMobile || open
                  ? { justifyContent: "initial" }
                  : { justifyContent: "center" },
              ]}
              onClick={() => handleNavigate(menu.link)}
            >
              <ListItemIcon
                sx={[
                  { minWidth: 0, justifyContent: "center" },
                  isMobile || open ? { mr: 3 } : { mr: "auto" },
                ]}
              >
                {menu.icon}
              </ListItemIcon>
              <ListItemText
                primary={menu.text}
                sx={[
                  { fontFamily: `${theme.typography.fontFamily} !important` },
                  isMobile || open ? { opacity: 1 } : { opacity: 0 },
                ]}
              />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </>
  );

  return (
    <Box sx={{ display: "flex" }}>
      <AppBar
        position="fixed"
        open={!isMobile && open}
        sx={{
          backgroundColor: theme.palette.primary.main,
          color: "#fff",
        }}
      >
        <Toolbar sx={{ justifyContent: "space-between" }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
            }}
          >
            <IconButton
              color="inherit"
              aria-label="open drawer"
              onClick={handleDrawerOpen}
              edge="start"
              sx={[
                {
                  marginRight: 5,
                },
                open && { display: "none" },
              ]}
            >
              <MenuIcon />
            </IconButton>
            <Typography
              variant="h6"
              noWrap
              component="div"
              fontFamily={theme.typography.fontFamily}
              fontWeight={700}
            >
              Lesson Manager
            </Typography>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
            }}
          >
            <Button
              sx={{
                color: "inherit",
                gap: 1,
              }}
              onClick={async () => {
                // 保存していない変更があればその確認を、なければいつもの確認を出す
                const confirmed = getLeaveMessage()
                  ? await confirmLeave()
                  : await confirm({
                      title: "ログアウトしますか？",
                      confirmLabel: "ログアウト",
                    });
                if (confirmed) auth.signOut();
              }}
            >
              <LogoutIcon />
              <Typography
                sx={{
                  color: "inherit",
                  fontWeight: 700,
                  display: { xs: "none", md: "block" },
                  fontFamily: theme.typography.fontFamily,
                }}
              >
                ログアウト
              </Typography>
            </Button>
          </Box>
        </Toolbar>
      </AppBar>
      {isMobile ? (
        <MuiDrawer
          variant="temporary"
          open={open}
          onClose={handleDrawerClose}
          ModalProps={{ keepMounted: true }}
          sx={{
            "& .MuiDrawer-paper": { width: drawerWidth },
          }}
        >
          {drawerContent}
        </MuiDrawer>
      ) : (
        <Drawer variant="permanent" open={open}>
          {drawerContent}
        </Drawer>
      )}
    </Box>
  );
}
