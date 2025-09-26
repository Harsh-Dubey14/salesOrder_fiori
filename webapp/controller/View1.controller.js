sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/Table",
    "sap/m/Column",
    "sap/m/ColumnListItem",
    "sap/m/Text",
    "sap/m/Input",
    "sap/m/Label",
    "sap/ui/layout/VerticalLayout",
    "sap/ui/layout/HorizontalLayout"
], function (Controller, JSONModel, MessageToast, MessageBox, Dialog, Button, Table, Column, ColumnListItem, Text, Input, Label, VerticalLayout, HorizontalLayout) {
    "use strict";

    return Controller.extend("zsalesoder.controller.View1", {

        onInit: function () {
            const oModel = new JSONModel({
                salesOrder: "",
                salesOrderData: {},
                suggestedOrders: []
            });
            this.getView().setModel(oModel, "view");
        },

        // Called when Enter is pressed or suggestion selected
        onCheckSalesOrder: function () {
            const oView = this.getView();
            const oViewModel = oView.getModel("view");
            const sOrder = oViewModel.getProperty("/salesOrder");

            if (!sOrder) {
                MessageToast.show("Please enter a Sales Order");
                return;
            }

            const oODataModel = oView.getModel();
            if (!oODataModel) {
                MessageToast.show("OData model not found!");
                return;
            }

            const sPath = `/ZC_SOH_FIORI('${sOrder}')`;

            oODataModel.read(sPath, {
                success: function (oData) {
                    const oResult = oData.results ? oData.results[0] : oData;

                    if (!oResult) {
                        MessageBox.error("Sales Order not found");
                        oViewModel.setProperty("/salesOrderData", {});
                    } else {
                        oViewModel.setProperty("/salesOrderData", oResult);

                        oView.byId("mainPage").setVisible(false);
                        oView.byId("detailsPage").setVisible(true);
                    }
                },
                error: function () {
                    MessageBox.error("Sales Order does not exist");
                    oViewModel.setProperty("/salesOrderData", {});
                }
            });
        },

        // Live suggestions for SalesOrder input
        onSalesOrderLiveChange: function (oEvent) {
            const sValue = oEvent.getParameter("value");
            const oView = this.getView();
            const oViewModel = oView.getModel("view");
            const oODataModel = oView.getModel();

            if (!sValue) {
                oViewModel.setProperty("/suggestedOrders", []);
                return;
            }

            oODataModel.read("/ZC_SOH_FIORI", {
                urlParameters: {
                    "$filter": `substringof('${encodeURIComponent(sValue)}', SalesOrder)`,
                    "$top": "10"
                },
                success: function (oData) {
                    const aSuggestions = oData.results.map(item => ({
                        SalesOrder: item.SalesOrder
                    }));
                    oViewModel.setProperty("/suggestedOrders", aSuggestions);
                },
                error: function () {
                    oViewModel.setProperty("/suggestedOrders", []);
                }
            });
        },

        // Open Filter-Based Value Help Dialog (F4)
        onOpenValueHelp: function () {
            const oView = this.getView();
            const oODataModel = oView.getModel();
            const oViewModel = oView.getModel("view");

            if (!this._oValueHelpDialog) {
                // Inputs for filtering
                const oSalesOrderInput = new Input({placeholder: "Sales Order"});
                const oSoldToInput = new Input({placeholder: "Sold To Party"});
                const oPOInput = new Input({placeholder: "Purchase Order"});

                const oFilterLayout = new VerticalLayout({
                    content: [
                        new HorizontalLayout({content: [new Label({text: "Sales Order:"}), oSalesOrderInput]}),
                        new HorizontalLayout({content: [new Label({text: "Sold To Party:"}), oSoldToInput]}),
                        new HorizontalLayout({content: [new Label({text: "Purchase Order:"}), oPOInput]})
                    ]
                });

                const oTable = new Table({
                    headerText: "Search Results",
                    columns: [
                        new Column({header: new Text({text: "Sales Order"})}),
                        new Column({header: new Text({text: "Sold To Party"})}),
                        new Column({header: new Text({text: "Purchase Order"})})
                    ]
                });

                const oDialog = new Dialog({
                    title: "Search Sales Order",
                    contentWidth: "70%",
                    content: [oFilterLayout, oTable],
                    beginButton: new Button({
                        text: "Search",
                        press: function () {
                            // Only search if at least one field is filled
                            if (!oSalesOrderInput.getValue() && !oSoldToInput.getValue() && !oPOInput.getValue()) {
                                MessageToast.show("Please enter at least one field to search.");
                                oTable.setModel(new JSONModel({results: []}));
                                return;
                            }

                            // Build dynamic filter
                            let aFilters = [];
                            if (oSalesOrderInput.getValue()) aFilters.push(`substringof('${encodeURIComponent(oSalesOrderInput.getValue())}', SalesOrder)`);
                            if (oSoldToInput.getValue()) aFilters.push(`substringof('${encodeURIComponent(oSoldToInput.getValue())}', SoldToParty)`);
                            if (oPOInput.getValue()) aFilters.push(`substringof('${encodeURIComponent(oPOInput.getValue())}', PurchaseOrderByCustomer)`);

                            const sFilterString = aFilters.join(' and ');

                            // Read filtered OData
                            oODataModel.read("/ZC_SOH_FIORI", {
                                urlParameters: {
                                    "$filter": sFilterString,
                                    "$top": "50"
                                },
                                success: function (oData) {
                                    const oTableModel = new JSONModel(oData);
                                    oTable.setModel(oTableModel);
                                    oTable.bindItems({
                                        path: "/results",
                                        template: new ColumnListItem({
                                            cells: [
                                                new Text({text: "{SalesOrder}"}),
                                                new Text({text: "{SoldToParty}"}),
                                                new Text({text: "{PurchaseOrderByCustomer}"})
                                            ],
                                            type: "Active",
                                            press: function (oEvent) {
                                                const oItem = oEvent.getSource();
                                                const oCtx = oItem.getBindingContext();
                                                const oSelected = oCtx.getObject();

                                                oViewModel.setProperty("/salesOrder", oSelected.SalesOrder);
                                                oViewModel.setProperty("/salesOrderData", oSelected);

                                                oDialog.close();
                                                oView.byId("mainPage").setVisible(false);
                                                oView.byId("detailsPage").setVisible(true);
                                            }
                                        })
                                    });
                                },
                                error: function () {
                                    MessageToast.show("No results found.");
                                    oTable.setModel(new JSONModel({results: []}));
                                }
                            });
                        }
                    }),
                    endButton: new Button({
                        text: "Close",
                        press: function () {
                            oDialog.close();
                        }
                    })
                });

                this._oValueHelpDialog = oDialog;
                oView.addDependent(oDialog);
            }

            // Clear previous table data each time dialog opens
            const oTable = this._oValueHelpDialog.getContent()[1];
            oTable.setModel(new JSONModel({results: []}));

            this._oValueHelpDialog.open();
        },

        // Navigate back to main page
        onNavBack: function () {
            const oView = this.getView();
            const oViewModel = oView.getModel("view");

            oView.byId("detailsPage").setVisible(false);
            oView.byId("mainPage").setVisible(true);

            oViewModel.setProperty("/salesOrder", "");
            oViewModel.setProperty("/salesOrderData", {});
        }

    });
});
